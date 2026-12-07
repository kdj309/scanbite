import "reflect-metadata";
/**
 * Fills the catalog with Indian packs we don't have yet: the most-scanned
 * Open Food Facts products sold in India that have label photos, read by
 * our own label reader (OFF's typed values are often missing or estimated;
 * see the 2026-11-29 sample). Each read goes the way a user's photos do: a
 * pending version, then the same auto-promote check, so a shaky read waits
 * for review instead of going live. Tagged "off_photo".
 *
 * Only barcodes new to us: anything already in products or submissions is
 * skipped, checked again just before saving. Resumable: what's done is kept
 * in <dir>/state.json. Stops starting new reads at --max-usd.
 *
 * Photos: Open Food Facts contributors, CC BY-SA. Data: ODbL.
 *
 *   pnpm exec tsc -p tsconfig.json && \
 *     node --env-file=.env dist/admin/import-off-photos.js [--max-usd 20] \
 *     [--limit 5000] [--concurrency 3] [--dir ~/scanbite-off-import]
 */
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { getModelToken } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { AppModule } from "../app.module";
import { ObjectStorageService } from "../common/object-storage.service";
import { ConsensusService } from "../consensus/consensus.service";
import {
  Product,
  type ProductDocument,
} from "../database/schemas/product.schema";
import {
  ProductVersion,
  type ProductVersionDocument,
} from "../database/schemas/product-version.schema";
import {
  Submission,
  type SubmissionDocument,
} from "../database/schemas/submission.schema";
import { ProductVersionIngestionService } from "../product-versions/product-version-ingestion.service";
import { TieredVisionAdapter } from "../workers/vision/tiered-vision.adapter";
import type {
  ImportOptions,
  ImportOutcome,
  ImportState,
  OffPhotoHit,
  ReaderCall,
} from "./import-off-photos.types";

const SEARCH = "https://search.openfoodfacts.org/search";
const QUERY =
  'countries:"en:india" AND states:"en:nutrition-photo-selected" AND states:"en:ingredients-photo-selected"';
const FIELDS =
  "code,product_name,brands,quantity,image_front_url,image_ingredients_url,image_nutrition_url";
const PAGE_SIZE = 100;
const UA = "ScanBasket/1.0 (+https://github.com/kdj309/scanbite)";
const BARCODE = /^\d{8,14}$/;
/**
 * Lowest read confidence that goes live by itself. The vision eval
 * (docs/research/vision-eval/README.md) puts clear photos at 0.85–0.9 on
 * average and unreadable ones near zero; Dairy Milk read at 0.7, exact.
 */
const IMPORT_LIVE_CONFIDENCE = 0.7;
/** USD per million tokens; Gemini 2.5 Flash on OpenRouter is approximate. */
const PRICE = {
  gemini: { in: 0.3, out: 2.5 },
  claude: { in: 2, out: 10 },
} as const;

const logger = new Logger("ImportOffPhotos");

function options(argv: string[]): ImportOptions {
  const value = (name: string) => {
    const at = argv.indexOf(`--${name}`);
    return at >= 0 ? argv[at + 1] : undefined;
  };
  // A typo must not turn the spend cap off: NaN never compares as reached.
  const positive = (name: string, fallback: number) => {
    const n = Number(value(name) ?? fallback);
    if (!(n > 0)) {
      throw new Error(`--${name} must be a positive number`);
    }
    return n;
  };
  return {
    maxUsd: positive("max-usd", 20),
    limit: positive("limit", Infinity),
    concurrency: positive("concurrency", 3),
    dir: (value("dir") ?? join(homedir(), "scanbite-off-import")).replace(
      /^~/,
      homedir()
    ),
  };
}

/**
 * Every reader call's token use, from the responses themselves. Also notes
 * when OpenRouter says the credits are gone (402): every read after that
 * would quietly go to Claude at about ten times the price.
 */
function meterReaderCalls(calls: ReaderCall[], budget: { out: boolean }) {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const res = await realFetch(url, init);
    const target = url instanceof Request ? url.url : String(url);
    const tier = target.includes("openrouter")
      ? "gemini"
      : target.includes("anthropic")
        ? "claude"
        : null;
    if (tier === "gemini" && res.status === 402) {
      budget.out = true;
    }
    if (tier) {
      try {
        const body = (await res.clone().json()) as {
          usage?: Record<string, number>;
        };
        const usage = body.usage ?? {};
        calls.push({
          tier,
          in: usage.prompt_tokens ?? usage.input_tokens ?? 0,
          out: usage.completion_tokens ?? usage.output_tokens ?? 0,
        });
      } catch {
        calls.push({ tier, in: 0, out: 0 });
      }
    }
    return res;
  };
}

function spent(calls: readonly ReaderCall[]): number {
  return calls.reduce(
    (sum, c) =>
      sum + (c.in * PRICE[c.tier].in + c.out * PRICE[c.tier].out) / 1e6,
    0
  );
}

async function withRetries<T>(what: string, run: () => Promise<T>) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      if (attempt >= 6) {
        throw error;
      }
      logger.warn(`${what}: ${(error as Error).message}; retry ${attempt}`);
      await new Promise((r) => setTimeout(r, attempt * 10_000));
    }
  }
}

/** Most-scanned first, one page at a time. */
async function* offHits(): AsyncGenerator<OffPhotoHit> {
  for (let page = 1; ; page += 1) {
    const params = new URLSearchParams({
      q: QUERY,
      page_size: String(PAGE_SIZE),
      page: String(page),
      sort_by: "-unique_scans_n",
      fields: FIELDS,
    });
    const hits = await withRetries(`search page ${page}`, async () => {
      const res = await fetch(`${SEARCH}?${params}`, {
        headers: { "User-Agent": UA },
        signal: AbortSignal.timeout(60_000),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const body = (await res.json()) as { hits?: OffPhotoHit[] };
      return body.hits ?? [];
    });
    if (hits.length === 0) {
      return;
    }
    yield* hits;
  }
}

/** OFF's largest size, shrunk to 1280 px wide like the app's frames. */
async function download(url: string, file: string): Promise<Buffer> {
  if (!existsSync(file)) {
    const full = url.replace(/\.\d+\.jpg$/, ".full.jpg");
    const res = await fetch(full, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) {
      throw new Error(`photo HTTP ${res.status}`);
    }
    // Resized under a temp name, so a failed resize never leaves the
    // full-size photo behind for the next run to reuse.
    const temp = `${file}.part.jpg`;
    writeFileSync(temp, Buffer.from(await res.arrayBuffer()));
    execFileSync("sips", ["--resampleWidth", "1280", temp], {
      stdio: "ignore",
    });
    renameSync(temp, file);
  }
  return readFileSync(file);
}

function brandOf(hit: OffPhotoHit): string {
  return Array.isArray(hit.brands) ? (hit.brands[0] ?? "") : (hit.brands ?? "");
}

async function main() {
  const opts = options(process.argv.slice(2));
  mkdirSync(join(opts.dir, "photos"), { recursive: true });
  const stateFile = join(opts.dir, "state.json");
  const state: ImportState = existsSync(stateFile)
    ? (JSON.parse(readFileSync(stateFile, "utf8")) as ImportState)
    : {};
  const save = () => writeFileSync(stateFile, JSON.stringify(state, null, 1));

  const calls: ReaderCall[] = [];
  const openRouter = { out: false };
  meterReaderCalls(calls, openRouter);

  // The app's own services, without the HTTP server. The queue workers are
  // chosen when AppModule is imported, before this runs, so they can't be
  // switched off here: refuse rather than pull real jobs off the queue.
  if (process.env.WORKER_MODE === "true") {
    throw new Error("unset WORKER_MODE: the importer must not run workers");
  }
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ["error", "warn", "log"],
  });
  const products = app.get<Model<ProductDocument>>(getModelToken(Product.name));
  const submissions = app.get<Model<SubmissionDocument>>(
    getModelToken(Submission.name)
  );
  const versions = app.get<Model<ProductVersionDocument>>(
    getModelToken(ProductVersion.name)
  );
  const storage = app.get(ObjectStorageService);
  const reader = app.get(TieredVisionAdapter);
  const ingestion = app.get(ProductVersionIngestionService);
  const consensus = app.get(ConsensusService);

  const known = async (barcode: string) =>
    (await products.exists({ barcode })) !== null ||
    (await submissions.exists({ barcode })) !== null;

  async function importOne(hit: OffPhotoHit): Promise<ImportOutcome> {
    const code = hit.code;
    if (await known(code)) {
      return "known";
    }
    const photos = [
      ["front", hit.image_front_url],
      ["ingredients", hit.image_ingredients_url],
      ["nutrition", hit.image_nutrition_url],
    ].filter((p): p is [string, string] => Boolean(p[1]));
    const folder = join(opts.dir, "photos", code);
    mkdirSync(folder, { recursive: true });
    const keys: string[] = [];
    for (const [name, url] of photos) {
      const body = await download(url, join(folder, `${name}.jpg`));
      const key = `labels/off-import/${code}/${name}.jpg`;
      await storage.putLabelPhoto(key, body, "image/jpeg");
      keys.push(key);
    }

    const read = await reader.extract({ barcode: code, photoKeys: keys });
    // Someone may have scanned it while it was being read: theirs wins.
    if (await known(code)) {
      return "known";
    }
    const pending = await ingestion.createPendingVersion({
      barcode: code,
      name: read.name,
      brand: read.brand || brandOf(hit),
      category: read.category,
      ingredients: await ingestion.resolveIngredients(read.ingredients),
      nutrition: read.nutrition,
      nova_group: read.nova_group,
      additive_count: read.additive_count,
      extraction_confidence: read.extraction_confidence,
      source: "off_photo",
      image_url: hit.image_front_url ?? null,
      quantity: hit.quantity ?? null,
      serving: read.serving,
    });
    // Photos of two different packs: never promoted, like a user's. And
    // unlike a user's first read, no one's waiting on it: a shaky one waits
    // for review rather than going live unseen.
    if (
      read.photo_consistency === "inconsistent" ||
      read.extraction_confidence < IMPORT_LIVE_CONFIDENCE ||
      read.name.trim().toLowerCase() === "unknown"
    ) {
      return "needs_review";
    }
    // A scan that went live while this was saving wins too: a confident
    // import would otherwise supersede it.
    if (
      await versions.exists({
        barcode: code,
        status: "live",
        _id: { $ne: pending.id },
      })
    ) {
      return "needs_review";
    }
    const result = await consensus.promoteIfEligible(pending.id as string);
    return result.promoted ? "live" : "needs_review";
  }

  // Reads only: products we already have don't count.
  let started = 0;
  let stopped = "";
  const hits = offHits();
  // Hands out one hit at a time to each worker, skipping what's done.
  async function next(): Promise<OffPhotoHit | undefined> {
    for (;;) {
      // Search still failing after its retries (or refusing deep pages)
      // ends the list cleanly rather than crashing mid-import.
      const { value, done } = await hits.next().catch((error: unknown) => {
        logger.warn(`search stopped: ${(error as Error).message}`);
        return { value: undefined, done: true as const };
      });
      if (done) {
        return undefined;
      }
      // Failed reads are tried again on the next run.
      const before = state[value.code]?.outcome;
      if (!BARCODE.test(value.code) || (before && before !== "failed")) {
        continue;
      }
      if (!value.image_ingredients_url || !value.image_nutrition_url) {
        continue;
      }
      return value;
    }
  }
  let queue = Promise.resolve<OffPhotoHit | undefined>(undefined);
  const take = () => (queue = queue.then(next));

  async function worker() {
    for (;;) {
      if (openRouter.out) {
        stopped ||= "OpenRouter credits used up";
        return;
      }
      if (spent(calls) >= opts.maxUsd) {
        stopped ||= `spend cap $${opts.maxUsd} reached`;
        return;
      }
      if (started >= opts.limit) {
        stopped ||= `limit of ${opts.limit} reached`;
        return;
      }
      const hit = await take();
      if (!hit) {
        stopped ||= "no more OFF products";
        return;
      }
      let outcome: ImportOutcome;
      let note: string | undefined;
      try {
        outcome = await importOne(hit);
      } catch (error) {
        outcome = "failed";
        note = (error as Error).message.slice(0, 200);
      }
      if (outcome !== "known") {
        started += 1;
      }
      state[hit.code] = { outcome, at: new Date().toISOString(), note };
      save();
      logger.log(
        `${started} ${hit.code} ${outcome}${note ? ` (${note})` : ""} ${hit.product_name ?? ""} | spent $${spent(calls).toFixed(2)}`
      );
    }
  }

  await Promise.all(Array.from({ length: opts.concurrency }, worker));
  const tally: Record<string, number> = {};
  for (const { outcome } of Object.values(state)) {
    tally[outcome] = (tally[outcome] ?? 0) + 1;
  }
  logger.log(
    `Stopped: ${stopped}. This run $${spent(calls).toFixed(2)}. All runs: ${JSON.stringify(tally)}`
  );
  await app.close();
}

main().catch((error: unknown) => {
  logger.error(error);
  process.exit(1);
});
