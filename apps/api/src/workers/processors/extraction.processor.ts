import { OnWorkerEvent, Processor, WorkerHost } from "@nestjs/bullmq";
import { Logger } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Job, UnrecoverableError } from "bullmq";
import { Model } from "mongoose";
import {
  Submission,
  SubmissionDocument,
} from "../../database/schemas/submission.schema";
import { ExtractionPipeline } from "../extraction.pipeline";
import { JobQueuesService } from "../job-queues.service";
import { QUEUE_EXTRACTION, type ExtractJobData } from "../queue-names";

@Processor(QUEUE_EXTRACTION)
export class ExtractionProcessor extends WorkerHost {
  private readonly logger = new Logger(ExtractionProcessor.name);

  constructor(
    private readonly pipeline: ExtractionPipeline,
    private readonly queues: JobQueuesService,
    @InjectModel(Submission.name)
    private readonly submissions: Model<SubmissionDocument>
  ) {
    super();
  }

  async process(job: Job<ExtractJobData>): Promise<void> {
    await this.pipeline.processSubmission(job.data.submissionId);
  }

  @OnWorkerEvent("failed")
  async onFailed(
    job: Job<ExtractJobData> | undefined,
    error: Error
  ): Promise<void> {
    if (!job) {
      return;
    }
    this.logger.error(
      `extraction job ${job.id} failed: ${error.message}`,
      error.stack
    );
    const exhausted = await this.queues.moveToDeadLetterIfExhausted({
      sourceQueue: QUEUE_EXTRACTION,
      jobName: job.name,
      data: job.data,
      attemptsMade: job.attemptsMade,
      attempts: job.opts.attempts,
      failedReason: error.message,
      unrecoverable: error instanceof UnrecoverableError,
    });
    if (!exhausted) {
      return;
    }
    await this.submissions
      // Forget the checkpoints too: whatever runs this submission again
      // (after a fix) reads the photos afresh and builds its version from
      // that read, not from the earlier one.
      .updateOne(
        { _id: job.data.submissionId },
        {
          $set: {
            status: "failed",
            extraction: null,
            product_version_id: null,
          },
        }
      )
      .exec();
    const submission = await this.submissions
      .findById(job.data.submissionId)
      .exec();
    if (submission) {
      await this.queues.enqueueNotification({
        userId: String(submission.user_id),
        submissionId: job.data.submissionId,
        event: "failed",
      });
    }
  }
}
