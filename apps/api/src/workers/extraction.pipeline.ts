import { Inject, Injectable, Logger } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { UnrecoverableError } from "bullmq";
import { Model, Types } from "mongoose";
import type { PromoteResult } from "../consensus/consensus.service";
import { planAfterExtraction } from "../consensus/conflict";
import {
  ProductVersion,
  ProductVersionDocument,
} from "../database/schemas/product-version.schema";
import {
  Submission,
  SubmissionDocument,
} from "../database/schemas/submission.schema";
import {
  ProductVersionIngestionService,
  type ResolvedIngredientRow,
} from "../product-versions/product-version-ingestion.service";
import { confirmsVersion } from "../product-versions/product-summary";
import {
  snapshotFromIncoming,
  snapshotFromVersion,
} from "../product-versions/product-version-snapshot";
import { ScansService } from "../scans/scans.service";
import { ScoringService } from "../scoring/scoring.service";
import { JobQueuesService } from "./job-queues.service";
import type { ExtractionOutput } from "./vision/extraction-output";
import { VISION_PORT, type VisionPort } from "./vision/vision.port";
import type {
  ApplyPromoteResultInput,
  SubmissionOutcome,
} from "./extraction.pipeline.types";

@Injectable()
export class ExtractionPipeline {
  private readonly logger = new Logger(ExtractionPipeline.name);

  constructor(
    @InjectModel(Submission.name)
    private readonly submissions: Model<SubmissionDocument>,
    @InjectModel(ProductVersion.name)
    private readonly versions: Model<ProductVersionDocument>,
    @Inject(VISION_PORT) private readonly vision: VisionPort,
    private readonly ingestion: ProductVersionIngestionService,
    private readonly scoring: ScoringService,
    private readonly queues: JobQueuesService,
    private readonly scans: ScansService
  ) {}

  async processSubmission(submissionId: string): Promise<void> {
    const submission = await this.submissions.findById(submissionId).exec();
    if (!submission) {
      throw new UnrecoverableError(`Submission ${submissionId} not found`);
    }
    if (submission.status === "failed") {
      // Given up on (sweep) or failed for good; a replay resets it first.
      return;
    }
    if (submission.status === "ready" || submission.status === "needs_review") {
      // Finished on an earlier attempt, maybe before its push was queued.
      // The notification job id makes this a no-op if it already was.
      await this.notify(submission, submission.status);
      return;
    }

    const extracted = await this.readPhotos(submission);
    const ingredients = await this.ingestion.resolveIngredients(
      extracted.ingredients
    );

    if (submission.barcode === null) {
      await this.finishLabelCheck(submission, extracted, ingredients);
      return;
    }

    if (extracted.photo_consistency === "inconsistent") {
      // Confidently-extracted data from a mismatched photo set is worse than
      // low confidence on one product — always send to review, never promote.
      const pending = await this.pendingVersionFor(
        submission,
        extracted,
        ingredients
      );
      await this.finishSubmission(submission, {
        status: "needs_review",
        productVersionId: pending._id as Types.ObjectId,
        event: "needs_review",
      });
      this.logger.log(
        `Submission ${submissionId} flagged needs_review: photos were inconsistent`
      );
      return;
    }

    const earlier = await this.earlierPendingVersion(submission);
    if (earlier) {
      // An earlier attempt got as far as creating the version; finish that
      // step rather than planning again (which could orphan it).
      await this.queues.enqueuePromote({
        productVersionId: earlier.id as string,
        submissionId: submission.id as string,
      });
      return;
    }

    const live = await this.versions
      .findOne({ barcode: submission.barcode, status: "live" })
      .exec();

    const plan = planAfterExtraction({
      live: live ? snapshotFromVersion(live) : null,
      incoming: snapshotFromIncoming(extracted, ingredients),
    });

    if (plan.kind === "reuse_live" && live) {
      if (confirmsVersion(live, submission.user_id)) {
        // Conditional, so two matching submissions processed at once can't
        // both confirm, and the first confirmation time is kept.
        await this.versions.updateOne(
          { _id: live._id, confirmed_at: null },
          { $set: { confirmed_at: new Date() } }
        );
      }
      if (extracted.serving) {
        // The live version (often an OFF import) may not know its serving;
        // the photos can tell. Never overwrites one it has.
        await this.versions.updateOne(
          { _id: live._id, serving: null },
          { $set: { serving: extracted.serving } }
        );
      }
      await this.scoring.ensureScoringRecord(live);
      await this.finishSubmission(submission, {
        status: "ready",
        productVersionId: live._id as Types.ObjectId,
        event: "ready",
      });
      return;
    }

    const pending = await this.pendingVersionFor(
      submission,
      extracted,
      ingredients
    );
    await this.queues.enqueuePromote({
      productVersionId: pending.id as string,
      submissionId: submission.id as string,
    });
    this.logger.log(
      `Queued promote for submission ${submissionId} version ${pending.id as string}`
    );
  }

  /** The vision read, from the submission if an earlier attempt got one. */
  private async readPhotos(
    submission: SubmissionDocument
  ): Promise<ExtractionOutput> {
    if (submission.extraction) {
      return submission.extraction;
    }
    const extracted = await this.vision.extract({
      barcode: submission.barcode ?? `label check ${submission.id as string}`,
      photoKeys: submission.photo_keys,
    });
    submission.extraction = extracted;
    await submission.save();
    return extracted;
  }

  /** The pending version an earlier attempt of this job created, if any. */
  private async earlierPendingVersion(
    submission: SubmissionDocument
  ): Promise<ProductVersionDocument | null> {
    if (!submission.product_version_id) return null;
    return this.versions
      .findOne({ _id: submission.product_version_id, status: "pending" })
      .exec();
  }

  /**
   * This submission's pending version. Its id is saved on the submission
   * before the version is created, so a retry after a failure at any point
   * finds or creates that same version, never a second one.
   */
  private async pendingVersionFor(
    submission: SubmissionDocument,
    extracted: ExtractionOutput,
    ingredients: ResolvedIngredientRow[]
  ): Promise<ProductVersionDocument> {
    if (!submission.product_version_id) {
      submission.product_version_id = new Types.ObjectId();
      await submission.save();
    }
    const id = submission.product_version_id;
    const earlier = await this.versions.findById(id).exec();
    if (earlier) return earlier;
    return this.ingestion.createPendingVersion({
      _id: id,
      barcode: submission.barcode as string,
      name: extracted.name,
      brand: extracted.brand,
      category: extracted.category,
      ingredients,
      nutrition: extracted.nutrition,
      nova_group: extracted.nova_group,
      additive_count: extracted.additive_count,
      extraction_confidence: extracted.extraction_confidence,
      source: "user_submission",
      serving: extracted.serving,
      submitted_by: submission.user_id,
    });
  }

  /**
   * A pack with no barcode: what the photos said stays on the submission,
   * for this person alone — no product version, so nothing reaches the
   * catalog. Its Recent scans entry is made here, not by the app, so it's
   * there even if the app was closed while reading. Photos of two
   * different packs can't be checked as one, and there's no review for a
   * private check, so that's a failed read.
   */
  private async finishLabelCheck(
    submission: SubmissionDocument,
    extracted: ExtractionOutput,
    ingredients: ResolvedIngredientRow[]
  ): Promise<void> {
    if (extracted.photo_consistency === "inconsistent") {
      await this.finishSubmission(submission, {
        status: "failed",
        event: "failed",
      });
      return;
    }
    const label_facts = {
      name: extracted.name,
      brand: extracted.brand,
      category: extracted.category,
      ingredients,
      nutrition: extracted.nutrition,
      nova_group: extracted.nova_group,
      additive_count: extracted.additive_count,
      serving: extracted.serving,
    };
    submission.label_facts = label_facts;
    // Before it's marked ready: a failure here retries the whole job,
    // where a ready submission would be skipped.
    await this.scans.recordLabelCheck(
      Object.assign(submission, { label_facts })
    );
    await this.finishSubmission(submission, {
      status: "ready",
      event: "ready",
    });
  }

  private async finishSubmission(
    submission: SubmissionDocument,
    input: SubmissionOutcome
  ): Promise<void> {
    submission.status = input.status;
    if (input.productVersionId) {
      submission.product_version_id = input.productVersionId;
    }
    // Only from "processing": if the sweep gave up on it meanwhile, that
    // decision (and its push) stands.
    const moved = await this.submissions
      .updateOne(
        { _id: submission._id, status: "processing" },
        submission.getChanges()
      )
      .exec();
    if (moved.modifiedCount !== 1) {
      this.logger.warn(
        `Submission ${String(submission._id)} was no longer processing; left as it is`
      );
      return;
    }
    await this.notify(submission, input.event);
  }

  private notify(
    submission: SubmissionDocument,
    event: SubmissionOutcome["event"]
  ): Promise<void> {
    return this.queues.enqueueNotification({
      userId: String(submission.user_id),
      submissionId: submission.id as string,
      event,
    });
  }
}

export async function applyPromoteResult(
  input: ApplyPromoteResultInput
): Promise<void> {
  const status = statusForPromoteResult(input.result);
  // Only from "processing": a sweep give-up or an admin decision made
  // while this job waited stands.
  const submission = await input.submissions
    .findOneAndUpdate(
      { _id: input.submissionId, status: "processing" },
      { $set: { status } },
      { new: true }
    )
    .exec();
  if (!submission) {
    if (!(await input.submissions.exists({ _id: input.submissionId }))) {
      throw new UnrecoverableError(
        `Submission ${input.submissionId} not found`
      );
    }
    return;
  }
  await input.queues.enqueueNotification({
    userId: String(submission.user_id),
    submissionId: submission.id as string,
    event: status,
  });
}

// Only a genuinely pending-review version should surface as "needs_review" —
// "superseded" means a live version already exists, just from
// a different submission, so this one's outcome is "ready", not stuck pending.
function statusForPromoteResult(
  result: PromoteResult
): "ready" | "needs_review" | "failed" {
  if (result.promoted || result.reason === "superseded") {
    return "ready";
  }
  return result.reason === "rejected" ? "failed" : "needs_review";
}
