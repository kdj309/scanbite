/**
 * The stuck-submission sweep against real Mongo; queues are faked.
 *
 *   pnpm --filter api build && pnpm --filter api test:integration
 */
import "reflect-metadata";
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import mongoose, { Types } from "mongoose";
import { connectTestDb, dropTestDb } from "../common/integration-db";
import {
  Submission,
  SubmissionSchema,
} from "../database/schemas/submission.schema";
import {
  MAX_STUCK_RETRIES,
  STUCK_AFTER_MS,
  StuckSubmissionSweeper,
} from "./stuck-submissions";

describe("stuck submission sweep (integration)", () => {
  const submissions = mongoose.model(Submission.name, SubmissionSchema);
  const queued: string[] = [];
  const notified: string[] = [];
  let inFlight = new Set<string>();
  const sweeper = new StuckSubmissionSweeper(
    submissions as never,
    {
      jobInFlight: async (id: string) => inFlight.has(id),
      enqueueExtraction: async (id: string) => {
        queued.push(id);
        return true;
      },
      enqueueNotification: async (job: { event: string }) => {
        notified.push(job.event);
      },
    } as never
  );

  const now = new Date("2026-12-17T12:00:00Z");
  let seq = 0;
  /** A submission last updated `updatedAgoMs` ago. */
  async function submission(
    status: string,
    updatedAgoMs: number,
    stuckRetries = 0
  ) {
    const doc = await submissions.create({
      barcode: `89000000${String(seq++).padStart(5, "0")}`,
      photo_hash: `h${seq}`,
      photo_keys: [`labels/${seq}.jpg`],
      user_id: new Types.ObjectId(),
      status,
      stuck_retries: stuckRetries,
    });
    await submissions.collection.updateOne(
      { _id: doc._id },
      { $set: { updated_at: new Date(now.getTime() - updatedAgoMs) } }
    );
    return doc.id as string;
  }

  before(() => connectTestDb("foodscanner_test_sweep"));
  beforeEach(async () => {
    await submissions.deleteMany({});
    queued.splice(0);
    notified.splice(0);
    inFlight = new Set();
  });
  after(() => dropTestDb());

  it("queues a submission stuck in processing again, and leaves recent ones", async () => {
    const stuck = await submission("processing", STUCK_AFTER_MS + 60_000);
    await submission("processing", 60_000); // still within its time
    await submission("ready", STUCK_AFTER_MS * 4); // finished

    assert.deepEqual(await sweeper.sweep(now), { retried: 1, failed: 0 });
    assert.deepEqual(queued, [stuck]);
    assert.equal((await submissions.findById(stuck).orFail()).stuck_retries, 1);
    // Touched, so the next sweep gives that attempt time to run.
    assert.deepEqual(await sweeper.sweep(now), { retried: 0, failed: 0 });
  });

  it("leaves one whose job is still queued, and looks past it next time", async () => {
    const busy = await submission("processing", STUCK_AFTER_MS + 120_000);
    const lost = await submission("processing", STUCK_AFTER_MS + 60_000);
    inFlight.add(busy);
    assert.deepEqual(await sweeper.sweep(now), { retried: 1, failed: 0 });
    assert.deepEqual(queued, [lost]);
    const touched = await submissions.findById(busy).orFail();
    assert.equal(touched.updated_at.getTime(), now.getTime());
    assert.equal(touched.stuck_retries, 0);
  });

  it("gives up after a few tries: marks it failed and tells the person", async () => {
    const old = await submission(
      "processing",
      STUCK_AFTER_MS + 60_000,
      MAX_STUCK_RETRIES
    );
    assert.deepEqual(await sweeper.sweep(now), { retried: 0, failed: 1 });
    assert.equal((await submissions.findById(old).orFail()).status, "failed");
    assert.deepEqual(notified, ["failed"]);
  });
});
