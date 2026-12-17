import { Injectable, Logger } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import {
  Submission,
  SubmissionDocument,
} from "../database/schemas/submission.schema";
import { JobQueuesService } from "./job-queues.service";

/** A submission still "processing" after this long has probably lost its job. */
export const STUCK_AFTER_MS = 15 * 60 * 1000;
/** Queued again this many times without finishing: tell the person it failed. */
export const MAX_STUCK_RETRIES = 4;
const SWEEP_BATCH = 50;

export type StuckPlan = "retry" | "give_up";

/** What to do with a submission that has sat in "processing" too long. */
export function planForStuck(stuckRetries: number): StuckPlan {
  return stuckRetries >= MAX_STUCK_RETRIES ? "give_up" : "retry";
}

/**
 * Finds submissions that stopped moving: a job lost from Redis, a failure
 * handler that threw, a promote job that never ran. Each is queued for
 * extraction again (its checkpoints make that cheap: no second vision
 * read, no second version), or, after a few tries, marked failed with a
 * push, so nobody waits on "Reading the label" forever. One whose job is
 * still queued or running (a backlog) is left to it.
 */
@Injectable()
export class StuckSubmissionSweeper {
  private readonly logger = new Logger(StuckSubmissionSweeper.name);

  constructor(
    @InjectModel(Submission.name)
    private readonly submissions: Model<SubmissionDocument>,
    private readonly queues: JobQueuesService
  ) {}

  async sweep(now = new Date()): Promise<{ retried: number; failed: number }> {
    const stuck = await this.submissions
      .find({
        status: "processing",
        updated_at: { $lt: new Date(now.getTime() - STUCK_AFTER_MS) },
      })
      .sort({ updated_at: 1 })
      .limit(SWEEP_BATCH)
      .exec();

    let retried = 0;
    let failed = 0;
    for (const submission of stuck) {
      const id = submission.id as string;
      const versionId = submission.product_version_id
        ? String(submission.product_version_id)
        : null;
      if (await this.queues.jobInFlight(id, versionId)) {
        await this.touch(submission, now, 0);
        continue;
      }
      if (planForStuck(submission.stuck_retries) === "give_up") {
        if (await this.giveUp(submission)) failed++;
        continue;
      }
      if (await this.queues.enqueueExtraction(id)) retried++;
      await this.touch(submission, now, 1);
    }
    if (retried || failed) {
      this.logger.warn(
        `stuck submissions: ${retried} queued again, ${failed} marked failed`
      );
    }
    return { retried, failed };
  }

  /**
   * Moves it to the back of the sweep, so the next one gives this attempt
   * time to run and a backlog can't hide submissions behind it.
   */
  private async touch(
    submission: SubmissionDocument,
    now: Date,
    retries: number
  ): Promise<void> {
    await this.submissions
      .updateOne(
        { _id: submission._id, status: "processing" },
        { $set: { updated_at: now }, $inc: { stuck_retries: retries } },
        { timestamps: false } // keep our `now`, not the clock's
      )
      .exec();
  }

  private async giveUp(submission: SubmissionDocument): Promise<boolean> {
    // Its pending version (if any) is kept: it is a real read, and an
    // admin can still publish it.
    const marked = await this.submissions
      .updateOne(
        { _id: submission._id, status: "processing" },
        { $set: { status: "failed", extraction: null } }
      )
      .exec();
    if (marked.modifiedCount !== 1) return false;
    await this.queues.enqueueNotification({
      userId: String(submission.user_id),
      submissionId: submission.id as string,
      event: "failed",
    });
    return true;
  }
}
