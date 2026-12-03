/**
 * Recent scans against real Mongo: each product once (its latest scan),
 * misses left out, and paging that doesn't repeat a product.
 *
 *   pnpm --filter api build && pnpm --filter api test:integration
 */
import "reflect-metadata";
import { ConfigService } from "@nestjs/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import mongoose, { Types } from "mongoose";
import { connectTestDb, dropTestDb } from "../common/integration-db";
import {
  ProductVersion,
  ProductVersionSchema,
} from "../database/schemas/product-version.schema";
import { Scan, ScanSchema } from "../database/schemas/scan.schema";
import {
  Submission,
  SubmissionSchema,
} from "../database/schemas/submission.schema";
import { ProductSummaryService } from "../product-versions/product-summary";
import { LabelChecksService } from "../submissions/label-checks.service";
import { ScansService } from "./scans.service";

describe("recent scans (integration)", () => {
  const scans = mongoose.model(Scan.name, ScanSchema);
  const versions = mongoose.model(ProductVersion.name, ProductVersionSchema);
  const submissions = mongoose.model(Submission.name, SubmissionSchema);
  // Listing needs only the models; the rest are for creating scans.
  const service = new ScansService(
    scans as never,
    versions as never,
    null as never,
    null as never,
    null as never,
    null as never,
    new LabelChecksService(
      submissions as never,
      scans as never,
      null as never,
      null as never,
      new ProductSummaryService(new ConfigService({}) as never)
    )
  );

  before(() => connectTestDb("itest_scans"));
  after(() => dropTestDb());

  const user = () => ({
    userId: new Types.ObjectId().toString(),
    role: "user" as const,
    defaultMemberId: null,
    language: "en" as const,
  });
  let minute = 0;
  const scan = (userId: string, barcode: string, found = true) =>
    scans.create({
      user_id: new Types.ObjectId(userId),
      member_id: null,
      barcode,
      product_version_id: null,
      found,
      severity: found ? "red" : null,
      verdicts: [],
      rule_set_version: null,
      created_at: new Date(Date.UTC(2026, 9, 19, 12, minute++)),
    });

  it("lists each product once, at its latest scan, without misses", async () => {
    const me = user();
    await scan(me.userId, "3017620425035");
    await scan(me.userId, "5449000000996");
    await scan(me.userId, "20000017", false);
    const latest = await scan(me.userId, "3017620425035");

    const { items } = await service.listForHousehold(me, {});

    assert.deepEqual(
      items.map((item) => item.barcode),
      ["3017620425035", "5449000000996"]
    );
    assert.equal(items[0].id, latest.id);
  });

  it("pages without repeating a product", async () => {
    const me = user();
    await scan(me.userId, "11111111");
    await scan(me.userId, "22222222");
    await scan(me.userId, "11111111");
    await scan(me.userId, "33333333");

    const first = await service.listForHousehold(me, { limit: 2 });
    const second = await service.listForHousehold(me, {
      limit: 2,
      cursor: first.next_cursor ?? undefined,
    });

    assert.deepEqual(
      [...first.items, ...second.items].map((item) => item.barcode),
      ["33333333", "11111111", "22222222"]
    );
    assert.equal(second.next_cursor, null);
  });

  it("a label check taken again replaces the earlier one once read", async () => {
    const me = user();
    const owner = new Types.ObjectId(me.userId);
    const deletedPhotos: string[] = [];
    const recorder = new ScansService(
      scans as never,
      versions as never,
      null as never,
      { forLabelCheck: () => Promise.resolve(null) } as never,
      null as never,
      null as never,
      new LabelChecksService(
        submissions as never,
        scans as never,
        null as never,
        {
          deleteLabelPhoto: (key: string) => {
            deletedPhotos.push(key);
            return Promise.resolve();
          },
        } as never,
        new ProductSummaryService(new ConfigService({}) as never)
      )
    );
    const facts = {
      name: "Wafer",
      brand: "Nestle",
      category: "Biscuits",
      ingredients: [],
      nutrition: {},
    };
    const check = (hash: string, replaces: Types.ObjectId | null) =>
      submissions.create({
        barcode: null,
        photo_hash: hash,
        photo_keys: [`labels/no-barcode/${hash}.jpg`],
        user_id: owner,
        status: "ready",
        product_version_id: null,
        for_member_id: null,
        replaces_label_check_id: replaces,
        label_facts: facts,
      });

    const first = await check("first", null);
    await recorder.recordLabelCheck(first as never);
    const again = await check("again", first._id);
    await recorder.recordLabelCheck(again as never);

    const rows = await scans.find({ user_id: owner }).lean();
    assert.deepEqual(
      rows.map((row) => String(row.label_check_id)),
      [String(again._id)]
    );
    assert.equal(await submissions.exists({ _id: first._id }), null);
    assert.deepEqual(deletedPhotos, ["labels/no-barcode/first.jpg"]);
  });

  it("never removes someone else's label check", async () => {
    const me = user();
    const other = user();
    const recorder = new ScansService(
      scans as never,
      versions as never,
      null as never,
      { forLabelCheck: () => Promise.resolve(null) } as never,
      null as never,
      null as never,
      new LabelChecksService(
        submissions as never,
        scans as never,
        null as never,
        { deleteLabelPhoto: () => Promise.resolve() } as never,
        new ProductSummaryService(new ConfigService({}) as never)
      )
    );
    const theirs = await submissions.create({
      barcode: null,
      photo_hash: "theirs",
      photo_keys: [],
      user_id: new Types.ObjectId(other.userId),
      status: "ready",
      product_version_id: null,
      label_facts: {
        name: "X",
        brand: "B",
        category: "Biscuits",
        ingredients: [],
        nutrition: {},
      },
    });
    const mine = await submissions.create({
      barcode: null,
      photo_hash: "mine",
      photo_keys: [],
      user_id: new Types.ObjectId(me.userId),
      status: "ready",
      product_version_id: null,
      replaces_label_check_id: theirs._id,
      label_facts: {
        name: "X",
        brand: "B",
        category: "Biscuits",
        ingredients: [],
        nutrition: {},
      },
    });
    await recorder.recordLabelCheck(mine as never);

    assert.notEqual(await submissions.exists({ _id: theirs._id }), null);
  });
});
