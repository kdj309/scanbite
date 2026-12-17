import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type {
  DeadLetter,
  ListDeadLettersResponse,
  ListReviewQueueResponse,
  ReviewDecisionResponse,
} from "@foodscanner/shared";
import { Model, Types } from "mongoose";
import { toIso } from "../common/dates";
import { ConsensusService } from "../consensus/consensus.service";
import {
  ProductVersion,
  ProductVersionDocument,
} from "../database/schemas/product-version.schema";
import {
  Submission,
  SubmissionDocument,
} from "../database/schemas/submission.schema";
import type { DeadLetterPayload } from "../workers/dead-letter";
import { JobQueuesService } from "../workers/job-queues.service";
import {
  QUEUE_EXTRACTION,
  QUEUE_PROMOTE,
  type NotificationEvent,
} from "../workers/queue-names";

/**
 * The operator's way out of the states the pipeline can't leave by itself:
 * photo reads waiting for a human ("needs review"), and jobs that used up
 * their retries (dead letters).
 */
@Injectable()
export class AdminReviewService {
  constructor(
    @InjectModel(ProductVersion.name)
    private readonly versions: Model<ProductVersionDocument>,
    @InjectModel(Submission.name)
    private readonly submissions: Model<SubmissionDocument>,
    private readonly consensus: ConsensusService,
    private readonly queues: JobQueuesService
  ) {}

  /**
   * Pending reads someone is waiting on, and reads the OFF photo importer
   * left for review (no one waits on those), oldest first.
   */
  async reviewQueue(): Promise<ListReviewQueueResponse> {
    const waiting = await this.submissions
      .find({ status: "needs_review", product_version_id: { $ne: null } })
      .sort({ created_at: 1 })
      .exec();
    const byVersion = new Map<string, SubmissionDocument[]>();
    for (const submission of waiting) {
      const key = String(submission.product_version_id);
      byVersion.set(key, [...(byVersion.get(key) ?? []), submission]);
    }
    const versions = await this.versions
      .find({
        status: "pending",
        $or: [
          {
            _id: {
              $in: [...byVersion.keys()].map((id) => new Types.ObjectId(id)),
            },
          },
          { source: "off_photo" },
        ],
      })
      .exec();
    const lives = await this.versions
      .find({
        barcode: { $in: versions.map((v) => v.barcode) },
        status: "live",
      })
      .exec();
    const liveByBarcode = new Map(
      lives.map((v) => [v.barcode, v.id as string])
    );

    const items = versions.map((version) => {
      const subs = byVersion.get(version.id as string) ?? [];
      return {
        product_version_id: version.id as string,
        barcode: version.barcode,
        name: version.name,
        brand: version.brand,
        category: version.category,
        extraction_confidence: version.extraction_confidence ?? null,
        ingredient_count: version.ingredients.length,
        live_version_id: liveByBarcode.get(version.barcode) ?? null,
        submission_ids: subs.map((s) => s.id as string),
        photo_keys: subs.flatMap((s) => s.photo_keys),
        submitted_at: toIso(subs[0]?.created_at ?? version.created_at),
      };
    });
    items.sort((a, b) => a.submitted_at.localeCompare(b.submitted_at));
    return { items };
  }

  /**
   * Publishes the read; everyone waiting on it gets "ready". Safe to retry:
   * an already-published version just settles anyone still waiting.
   */
  async approve(versionId: string): Promise<ReviewDecisionResponse> {
    const status = await this.versionStatus(versionId);
    if (status === "pending") {
      await this.consensus.promoteApproved(versionId);
    } else if (status === "rejected") {
      throw new ConflictException("Version was rejected");
    }
    return {
      product_version_id: versionId,
      decision: "approved",
      submissions_updated: await this.settleWaiting(versionId, "ready"),
    };
  }

  /**
   * Discards the read; everyone waiting on it is told it failed. Safe to
   * retry, like approve.
   */
  async reject(versionId: string): Promise<ReviewDecisionResponse> {
    const status = await this.versionStatus(versionId);
    if (status === "pending") {
      const rejected = await this.versions
        .updateOne(
          { _id: versionId, status: "pending" },
          { $set: { status: "rejected" } }
        )
        .exec();
      if (rejected.modifiedCount !== 1) {
        throw new ConflictException("Version changed; try again");
      }
    } else if (status !== "rejected") {
      throw new ConflictException(`Version is ${status}, not pending`);
    }
    return {
      product_version_id: versionId,
      decision: "rejected",
      submissions_updated: await this.settleWaiting(versionId, "failed"),
    };
  }

  async deadLetters(): Promise<ListDeadLettersResponse> {
    const jobs = await this.queues.deadLetters();
    const items: DeadLetter[] = jobs.map((job) => ({
      id: String(job.id),
      source_queue: job.data.sourceQueue,
      job_name: job.data.jobName,
      failed_reason: job.data.failedReason,
      attempts_made: job.data.attemptsMade,
      submission_id: submissionIdOf(job.data),
      dead_at: toIso(new Date(job.timestamp)),
      replayable: isReplayable(job.data),
    }));
    return { items };
  }

  /**
   * Runs a dead extraction or promote job again, from the start: the
   * submission goes back to "processing" without its checkpoints (whatever
   * went wrong may have been in them), then the dead letter is removed.
   */
  async replay(deadLetterId: string): Promise<void> {
    const job = await this.queues.deadLetter(deadLetterId);
    if (!job) throw new NotFoundException("Dead letter not found");
    const submissionId = submissionIdOf(job.data);
    if (!isReplayable(job.data) || !submissionId) {
      throw new BadRequestException(
        "Only extraction and promote jobs can be replayed"
      );
    }
    if (await this.queues.jobInFlight(submissionId, null)) {
      throw new ConflictException("Its submission is being read right now");
    }
    // Only a failed one: a submission that finished since (sweep, retry)
    // keeps its result.
    const reset = await this.submissions
      .updateOne(
        { _id: submissionId, status: "failed" },
        {
          $set: {
            status: "processing",
            extraction: null,
            product_version_id: null,
            stuck_retries: 0,
          },
        }
      )
      .exec();
    if (reset.matchedCount !== 1) {
      const exists = await this.submissions.exists({ _id: submissionId });
      if (!exists) throw new NotFoundException("Its submission is gone");
      throw new ConflictException("Its submission has not failed");
    }
    // So its person hears how this run goes, even if they heard last time.
    await this.queues.clearNotifications(submissionId);
    await this.queues.enqueueExtraction(submissionId);
    await job.remove();
  }

  private async versionStatus(versionId: string) {
    const version = await this.versions
      .findById(versionId, { status: 1 })
      .exec();
    if (!version) throw new NotFoundException("Product version not found");
    return version.status;
  }

  /**
   * Moves everyone waiting on the version to `event` and queues their push.
   * Also re-queues pushes for ones already moved, in case a retry follows
   * a failure between the two (the push's job id makes that a no-op once
   * sent).
   */
  private async settleWaiting(
    versionId: string,
    event: Extract<NotificationEvent, "ready" | "failed">
  ): Promise<number> {
    const affected = await this.submissions
      .find({
        product_version_id: versionId,
        status: { $in: ["needs_review", event] },
      })
      .exec();
    let moved = 0;
    for (const submission of affected) {
      if (submission.status === "needs_review") {
        const result = await this.submissions
          .updateOne(
            { _id: submission._id, status: "needs_review" },
            { $set: { status: event } }
          )
          .exec();
        if (result.modifiedCount !== 1) continue;
        moved++;
      }
      await this.queues.enqueueNotification({
        userId: String(submission.user_id),
        submissionId: submission.id as string,
        event,
      });
    }
    return moved;
  }
}

function submissionIdOf(payload: DeadLetterPayload): string | null {
  const data = payload.data as { submissionId?: unknown } | null;
  const id = data?.submissionId;
  return typeof id === "string" && Types.ObjectId.isValid(id) ? id : null;
}

/**
 * A dead promote job is replayed as a fresh extraction of its submission
 * (cheap: no checkpoint means one new read, and it re-plans against
 * whatever is live now). Pushes and anything else are not worth replaying.
 */
function isReplayable(payload: DeadLetterPayload): boolean {
  return (
    payload.sourceQueue === QUEUE_EXTRACTION ||
    payload.sourceQueue === QUEUE_PROMOTE
  );
}
