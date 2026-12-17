import { Injectable } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { Job, Queue } from "bullmq";
import {
  deadLetterPayload,
  shouldMoveToDeadLetter,
  type DeadLetterPayload,
} from "./dead-letter";
import {
  JOB_CHECK_PUSH_RECEIPTS,
  JOB_DEAD_LETTER,
  JOB_EXTRACT,
  JOB_NOTIFY,
  JOB_PROMOTE,
  QUEUE_DLQ,
  QUEUE_EXTRACTION,
  QUEUE_NOTIFICATION,
  QUEUE_PROMOTE,
  type CheckPushReceiptsJobData,
  type ExtractJobData,
  type NotifyJobData,
  type PromoteJobData,
} from "./queue-names";
import type { FailedJob } from "./job-queues.types";

/**
 * A deterministic job id, so the same work can't be queued twice at once.
 * BullMQ rejects ":" in custom ids (it's Redis's key separator) — hence "-".
 */
export function dedupeJobId(...parts: string[]): string {
  return parts.join("-");
}

const EXTRACT_JOB_OPTS = {
  attempts: 5,
  backoff: { type: "exponential" as const, delay: 2000 },
};

@Injectable()
export class JobQueuesService {
  constructor(
    @InjectQueue(QUEUE_EXTRACTION) private readonly extraction: Queue,
    @InjectQueue(QUEUE_NOTIFICATION) private readonly notification: Queue,
    @InjectQueue(QUEUE_PROMOTE) private readonly promote: Queue,
    @InjectQueue(QUEUE_DLQ) private readonly dlq: Queue
  ) {}

  /**
   * BullMQ silently no-ops `add()` when a job with the given jobId already
   * exists in Redis — even in a terminal "failed" state. The returned Job
   * object misleadingly reflects the new data passed in, but nothing is
   * actually written; the stale job just sits there forever. Any queue
   * using a deterministic jobId (to dedupe in-flight work) must clear a
   * finished job first, or a single failure permanently blocks all future
   * retries for that same id.
   *
   * @returns true if it's safe to add (no job existed, or a finished one
   * was just removed); false if a job is already in flight and should be
   * left alone.
   */
  private async clearFinishedJob(
    queue: Queue,
    jobId: string
  ): Promise<boolean> {
    const existing = await queue.getJob(jobId);
    if (!existing) {
      return true;
    }
    const state = await existing.getState();
    if (state === "completed" || state === "failed") {
      await existing.remove();
      return true;
    }
    return false;
  }

  /** @returns false if that submission's extraction is already in flight. */
  async enqueueExtraction(submissionId: string): Promise<boolean> {
    const jobId = dedupeJobId(JOB_EXTRACT, submissionId);
    if (!(await this.clearFinishedJob(this.extraction, jobId))) {
      return false;
    }
    await this.extraction.add(
      JOB_EXTRACT,
      { submissionId } satisfies ExtractJobData,
      { jobId, ...EXTRACT_JOB_OPTS }
    );
    return true;
  }

  async enqueuePromote(data: PromoteJobData): Promise<void> {
    const jobId = dedupeJobId(
      JOB_PROMOTE,
      data.submissionId,
      data.productVersionId
    );
    if (!(await this.clearFinishedJob(this.promote, jobId))) {
      return;
    }
    await this.promote.add(JOB_PROMOTE, data, {
      jobId,
      attempts: 5,
      backoff: { type: "exponential", delay: 2000 },
    });
  }

  /**
   * One push per submission and event: the id dedupes the re-enqueue a
   * retried job makes, so a user never gets the same push twice. Unlike
   * extraction, a finished job is not cleared first — that is the point.
   */
  async enqueueNotification(data: NotifyJobData): Promise<void> {
    await this.notification.add(JOB_NOTIFY, data, {
      jobId: dedupeJobId(JOB_NOTIFY, data.submissionId, data.event),
      attempts: 3,
      backoff: { type: "exponential", delay: 1000 },
    });
  }

  /** Expo recommends checking receipts 15 min after sending; it keeps them
   *  for 24 h, so retries have plenty of room. */
  async enqueuePushReceiptCheck(data: CheckPushReceiptsJobData): Promise<void> {
    await this.notification.add(JOB_CHECK_PUSH_RECEIPTS, data, {
      delay: 15 * 60 * 1000,
      attempts: 3,
      backoff: { type: "exponential", delay: 60_000 },
    });
  }

  async enqueueDeadLetter(payload: DeadLetterPayload): Promise<void> {
    await this.dlq.add(JOB_DEAD_LETTER, payload, { attempts: 1 });
  }

  /** The newest dead letters, up to `limit`. */
  async deadLetters(limit = 100): Promise<Job<DeadLetterPayload>[]> {
    // BullMQ pages each state separately; merge, then take the newest.
    const jobs = (await this.dlq.getJobs(
      ["completed", "failed", "waiting", "active", "delayed"],
      0,
      limit - 1
    )) as Job<DeadLetterPayload>[];
    return jobs.sort((a, b) => b.timestamp - a.timestamp).slice(0, limit);
  }

  /**
   * Whether an extraction job, or the promote job for `versionId`, is
   * still queued or running for this submission.
   */
  async jobInFlight(
    submissionId: string,
    versionId: string | null
  ): Promise<boolean> {
    const jobs = [
      await this.extraction.getJob(dedupeJobId(JOB_EXTRACT, submissionId)),
      versionId
        ? await this.promote.getJob(
            dedupeJobId(JOB_PROMOTE, submissionId, versionId)
          )
        : undefined,
    ];
    for (const job of jobs) {
      if (!job) continue;
      const state = await job.getState();
      if (state !== "completed" && state !== "failed" && state !== "unknown") {
        return true;
      }
    }
    return false;
  }

  /**
   * Forgets the pushes already sent for a submission, so a run started
   * again (admin replay) can tell its person how it went this time.
   */
  async clearNotifications(submissionId: string): Promise<void> {
    for (const event of ["ready", "needs_review", "failed"] as const) {
      await this.clearFinishedJob(
        this.notification,
        dedupeJobId(JOB_NOTIFY, submissionId, event)
      );
    }
  }

  async deadLetter(id: string): Promise<Job<DeadLetterPayload> | undefined> {
    return this.dlq.getJob(id);
  }

  async moveToDeadLetterIfExhausted(input: FailedJob): Promise<boolean> {
    if (
      !shouldMoveToDeadLetter(
        input.attemptsMade,
        input.attempts,
        input.unrecoverable
      )
    ) {
      return false;
    }
    await this.enqueueDeadLetter(
      deadLetterPayload({
        sourceQueue: input.sourceQueue,
        jobName: input.jobName,
        data: input.data,
        failedReason: input.failedReason,
        attemptsMade: input.attemptsMade,
      })
    );
    return true;
  }
}
