/**
 * The admin review queue and dead-letter replay against real Mongo;
 * queues are faked.
 *
 *   pnpm --filter api build && pnpm --filter api test:integration
 */
import "reflect-metadata";
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import mongoose, { Types } from "mongoose";
import { connectTestDb, dropTestDb } from "../common/integration-db";
import { ConsensusService } from "../consensus/consensus.service";
import {
  ProductVersion,
  ProductVersionSchema,
} from "../database/schemas/product-version.schema";
import { Product, ProductSchema } from "../database/schemas/product.schema";
import {
  Submission,
  SubmissionSchema,
} from "../database/schemas/submission.schema";
import type { DeadLetterPayload } from "../workers/dead-letter";
import { AdminReviewService } from "./admin-review.service";

const BARCODE = "8901111111111";

describe("admin review and dead letters (integration)", () => {
  const versions = mongoose.model(ProductVersion.name, ProductVersionSchema);
  const products = mongoose.model(Product.name, ProductSchema);
  const submissions = mongoose.model(Submission.name, SubmissionSchema);
  const consensus = new ConsensusService(
    mongoose.connection,
    versions as never,
    products as never
  );
  const notified: string[] = [];
  let notifyFails = false;
  const extracted: string[] = [];
  const dead = new Map<string, { data: DeadLetterPayload; removed: boolean }>();
  const review = new AdminReviewService(
    versions as never,
    submissions as never,
    consensus,
    {
      enqueueNotification: async (job: { event: string }) => {
        if (notifyFails) throw new Error("redis down");
        notified.push(job.event);
      },
      jobInFlight: async () => false,
      clearNotifications: async () => undefined,
      enqueueExtraction: async (id: string) => {
        extracted.push(id);
        return true;
      },
      deadLetter: async (id: string) => {
        const entry = dead.get(id);
        return entry
          ? {
              data: entry.data,
              remove: async () => {
                entry.removed = true;
              },
            }
          : undefined;
      },
    } as never
  );

  /** A live version, and a pending read of it that someone waits on. */
  async function waitingOnReview() {
    const product = await products.create({ barcode: BARCODE });
    const base = {
      product_id: product._id,
      barcode: BARCODE,
      name: "Masala oats",
      brand: "Brand",
      category: "Breakfast cereals",
      source: "user_submission",
    };
    const live = await versions.create({ ...base, status: "live" });
    const pending = await versions.create({
      ...base,
      status: "pending",
      extraction_confidence: 0.4,
    });
    const submission = await submissions.create({
      barcode: BARCODE,
      photo_hash: "h1",
      photo_keys: ["labels/a.jpg"],
      user_id: new Types.ObjectId(),
      status: "needs_review",
      product_version_id: pending._id,
    });
    return {
      live: live.id as string,
      pending: pending.id as string,
      submission: submission.id as string,
    };
  }

  before(async () => {
    await connectTestDb("foodscanner_test_admin_review");
    await versions.init();
  });
  beforeEach(async () => {
    await versions.deleteMany({});
    await products.deleteMany({});
    await submissions.deleteMany({});
    notified.splice(0);
    notifyFails = false;
    extracted.splice(0);
    dead.clear();
  });
  after(() => dropTestDb());

  it("lists reads waiting for review with what they would replace", async () => {
    const ids = await waitingOnReview();
    const { items } = await review.reviewQueue();
    assert.equal(items.length, 1);
    assert.equal(items[0].product_version_id, ids.pending);
    assert.equal(items[0].live_version_id, ids.live);
    assert.deepEqual(items[0].submission_ids, [ids.submission]);
  });

  it("approving publishes the read and tells whoever waited", async () => {
    const ids = await waitingOnReview();
    const result = await review.approve(ids.pending);
    assert.equal(result.submissions_updated, 1);
    assert.equal((await versions.findById(ids.pending))?.status, "live");
    assert.equal((await versions.findById(ids.live))?.status, "superseded");
    assert.equal((await submissions.findById(ids.submission))?.status, "ready");
    assert.deepEqual(notified, ["ready"]);
    assert.equal((await review.reviewQueue()).items.length, 0);
  });

  it("rejecting keeps the live version and tells whoever waited", async () => {
    const ids = await waitingOnReview();
    await review.reject(ids.pending);
    assert.equal((await versions.findById(ids.pending))?.status, "rejected");
    assert.equal((await versions.findById(ids.live))?.status, "live");
    assert.equal(
      (await submissions.findById(ids.submission))?.status,
      "failed"
    );
    assert.deepEqual(notified, ["failed"]);
    await assert.rejects(review.approve(ids.pending), /rejected/);
  });

  it("replays a dead extraction from scratch and removes the dead letter", async () => {
    const submission = await submissions.create({
      barcode: BARCODE,
      photo_hash: "h2",
      photo_keys: ["labels/b.jpg"],
      user_id: new Types.ObjectId(),
      status: "failed",
      extraction: { name: "old read" },
    });
    const id = submission.id as string;
    dead.set("7", {
      data: {
        sourceQueue: "extraction",
        jobName: "extract",
        data: { submissionId: id },
        failedReason: "boom",
        attemptsMade: 5,
      },
      removed: false,
    });

    await review.replay("7");

    const reset = await submissions.findById(id).orFail();
    assert.equal(reset.status, "processing");
    assert.equal(reset.extraction, null);
    assert.deepEqual(extracted, [id]);
    assert.equal(dead.get("7")?.removed, true);
  });

  it("an approve that failed partway can be sent again", async () => {
    const ids = await waitingOnReview();
    notifyFails = true;
    await assert.rejects(review.approve(ids.pending), /redis down/);
    notifyFails = false;
    const retried = await review.approve(ids.pending);
    assert.equal(retried.decision, "approved");
    assert.equal((await submissions.findById(ids.submission))?.status, "ready");
    assert.deepEqual(notified, ["ready"]);
  });

  it("lists OFF photo reads left for review, though no one waits on them", async () => {
    const product = await products.create({ barcode: BARCODE });
    const read = await versions.create({
      product_id: product._id,
      barcode: BARCODE,
      name: "Biscuits",
      brand: "Brand",
      category: "Biscuits",
      source: "off_photo",
      status: "pending",
    });
    const { items } = await review.reviewQueue();
    assert.deepEqual(
      items.map((i) => i.product_version_id),
      [read.id as string]
    );
  });

  it("won't replay a submission that has finished since", async () => {
    const submission = await submissions.create({
      barcode: BARCODE,
      photo_hash: "h3",
      photo_keys: ["labels/c.jpg"],
      user_id: new Types.ObjectId(),
      status: "ready",
    });
    dead.set("9", {
      data: {
        sourceQueue: "extraction",
        jobName: "extract",
        data: { submissionId: submission.id as string },
        failedReason: "boom",
        attemptsMade: 5,
      },
      removed: false,
    });
    await assert.rejects(review.replay("9"), /has not failed/);
    assert.equal((await submissions.findById(submission.id))?.status, "ready");
    assert.equal(dead.get("9")?.removed, false);
  });

  it("won't replay a dead push", async () => {
    dead.set("8", {
      data: {
        sourceQueue: "notification",
        jobName: "notify",
        data: {},
        failedReason: "x",
        attemptsMade: 3,
      },
      removed: false,
    });
    await assert.rejects(review.replay("8"), /can be replayed/);
  });
});
