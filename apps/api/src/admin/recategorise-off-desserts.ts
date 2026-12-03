import "reflect-metadata";
/**
 * Re-files photo-imported products stored under the dessert shelf's name.
 * The label-read prompt used to offer "Desserts & ice cream" alongside its
 * two kinds, and 104 imports (mostly ice creams) came back with the shelf
 * name: on the shelf, but outside both WHO dessert groups, so they were
 * scored on general limits and left out of dessert swaps (2026-12-03).
 *
 * Each one's stored label photos are read again with today's prompt, which
 * offers only "Ice cream" and "Dairy desserts" on that shelf (or another
 * shelf, for syrups and mixes). Only the category is replaced; the version's
 * scoring records and cached verdicts are dropped so its next read rescores.
 *
 * Reads either way (~$0.001 each); writes only with --apply. Photos come
 * from the importer's cache folder (--dir, default ~/scanbite-off-import).
 *
 *   node --env-file=.env dist/admin/recategorise-off-desserts.js [--apply]
 */
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { NestFactory } from "@nestjs/core";
import { getModelToken } from "@nestjs/mongoose";
import { verdictCacheKeyPattern } from "@foodscanner/shared";
import type { Model } from "mongoose";
import { AppModule } from "../app.module";
import { RedisCacheService } from "../common/redis-cache.service";
import {
  ProductVersion,
  ProductVersionDocument,
} from "../database/schemas/product-version.schema";
import {
  ScoringRecord,
  ScoringRecordDocument,
} from "../database/schemas/scoring-record.schema";
import { TieredVisionAdapter } from "../workers/vision/tiered-vision.adapter";

const SHELF_NAME = "Desserts & ice cream";
const PHOTO_NAMES = ["front", "ingredients", "nutrition"];

function dirOption(argv: string[]): string {
  const index = argv.indexOf("--dir");
  if (index < 0) {
    return join(homedir(), "scanbite-off-import");
  }
  const dir = argv[index + 1];
  if (!dir) {
    throw new Error("--dir needs a folder");
  }
  return dir.replace(/^~/, homedir());
}

async function main() {
  const argv = process.argv.slice(2);
  const apply = argv.includes("--apply");
  const dir = dirOption(argv);
  if (process.env.WORKER_MODE === "true") {
    throw new Error("unset WORKER_MODE: this script must not run workers");
  }
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ["error", "warn"],
  });
  const versions = app.get<Model<ProductVersionDocument>>(
    getModelToken(ProductVersion.name)
  );
  const scoringRecords = app.get<Model<ScoringRecordDocument>>(
    getModelToken(ScoringRecord.name)
  );
  const redis = app.get(RedisCacheService);
  const reader = app.get(TieredVisionAdapter);

  const stuck = await versions
    .find(
      { source: "off_photo", category: SHELF_NAME },
      { barcode: 1, name: 1, status: 1 }
    )
    .lean();
  const tally = new Map<string, number>();
  let failed = 0;

  for (const version of stuck) {
    const code = version.barcode;
    const photoKeys = PHOTO_NAMES.filter((name) =>
      existsSync(join(dir, "photos", code, `${name}.jpg`))
    ).map((name) => `labels/off-import/${code}/${name}.jpg`);
    if (photoKeys.length === 0) {
      failed += 1;
      console.log(`${code} ${version.name}: no cached photos`);
      continue;
    }
    let category: string;
    try {
      category = (await reader.extract({ barcode: code, photoKeys })).category;
    } catch (error) {
      failed += 1;
      console.log(`${code} ${version.name}: ${(error as Error).message}`);
      continue;
    }
    tally.set(category, (tally.get(category) ?? 0) + 1);
    console.log(`${code} ${version.name} (${version.status}) -> ${category}`);
    // "unknown" would take it off every shelf: worse than where it is.
    if (apply && category !== SHELF_NAME && category !== "unknown") {
      await versions.updateOne({ _id: version._id }, { $set: { category } });
      await scoringRecords.deleteMany({ product_version_id: version._id });
      await redis.deleteByPattern(
        verdictCacheKeyPattern(code, String(version._id))
      );
    }
  }

  console.log(
    `\n${stuck.length} versions; ${failed} failed. ` +
      JSON.stringify(Object.fromEntries(tally)) +
      (apply ? " — written." : " (dry run; pass --apply to write).")
  );
  await app.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
