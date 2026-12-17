import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type {
  CreateSubmissionResponse,
  SubmissionStatusResponse,
} from "@foodscanner/shared";
import { createHash } from "node:crypto";
import { Model, Types } from "mongoose";
import { isDuplicateKeyError } from "../common/mongo-errors";
import { ObjectStorageService } from "../common/object-storage.service";
import {
  Submission,
  SubmissionDocument,
} from "../database/schemas/submission.schema";
import { JobQueuesService } from "../workers/job-queues.service";
import type { UploadedPhoto } from "./submissions.types";
import { sniffImageType } from "../common/image-type";

@Injectable()
export class SubmissionsService {
  private readonly logger = new Logger(SubmissionsService.name);

  constructor(
    @InjectModel(Submission.name)
    private readonly submissions: Model<SubmissionDocument>,
    private readonly storage: ObjectStorageService,
    private readonly queues: JobQueuesService
  ) {}

  /**
   * The same photos sent again (a resend after a lost reply) may say which
   * check they replace when the first send didn't; kept if it's still
   * being read, so the earlier check still goes once this one is.
   */
  private async rememberReplaced(
    existing: SubmissionDocument,
    replaces: string | null
  ): Promise<void> {
    if (
      existing.barcode !== null ||
      existing.status !== "processing" ||
      existing.replaces_label_check_id ||
      !replaces ||
      !Types.ObjectId.isValid(replaces) ||
      existing._id.equals(replaces)
    ) {
      return;
    }
    existing.replaces_label_check_id = new Types.ObjectId(replaces);
    await existing.save();
  }

  /** barcode null = a label check (a pack with no barcode), checked for
   *  forMemberId (null = everyone). */
  async create(
    barcode: string | null,
    userId: string,
    files: UploadedPhoto[] | undefined,
    forMemberId: string | null = null,
    /** A label check taken again: the one it replaces once read. */
    replaces: string | null = null
  ): Promise<CreateSubmissionResponse> {
    if (!files?.length) {
      throw new BadRequestException("at least one photo is required");
    }
    // The bytes decide the type, not the client's file name or MIME type.
    const types = files.map((file) => sniffImageType(file.buffer));
    if (types.some((type) => type === null)) {
      throw new BadRequestException("photos must be JPEG, PNG or WebP images");
    }

    const photoHashes = files.map((file) =>
      createHash("sha256").update(file.buffer).digest("hex")
    );
    // Order-independent so the same photos uploaded in a different order still dedup.
    const setHash = createHash("sha256")
      .update([...photoHashes].sort().join(":"))
      .digest("hex");

    // Matches the unique indexes: a label check is only a repeat for the
    // same person.
    const owner = new Types.ObjectId(userId);
    const same = barcode
      ? { barcode, photo_hash: setHash }
      : { barcode: null, user_id: owner, photo_hash: setHash };
    const existing = await this.submissions.findOne(same).exec();
    if (existing) {
      await this.rememberReplaced(existing, replaces);
      return { submission_id: existing.id as string };
    }

    const photoKeys = files.map(
      (file, index) =>
        `labels/${barcode ?? `no-barcode/${userId}`}/${setHash}/${photoHashes[index]}${types[index]!.ext}`
    );
    await Promise.all(
      files.map((file, index) =>
        this.storage.putLabelPhoto(
          photoKeys[index],
          file.buffer,
          types[index]!.mime
        )
      )
    );

    let created: SubmissionDocument;
    try {
      created = await this.submissions.create({
        barcode,
        photo_hash: setHash,
        photo_keys: photoKeys,
        user_id: owner,
        status: "processing",
        product_version_id: null,
        for_member_id: forMemberId ? new Types.ObjectId(forMemberId) : null,
        replaces_label_check_id:
          barcode === null && replaces && Types.ObjectId.isValid(replaces)
            ? new Types.ObjectId(replaces)
            : null,
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        const dup = await this.submissions.findOne(same).exec();
        if (dup) {
          return { submission_id: dup.id as string };
        }
      }
      throw error;
    }

    try {
      await this.queues.enqueueExtraction(created.id as string);
    } catch (error) {
      // Without its job a submission would stay "processing" forever, and
      // the duplicate check above would hand it back on every retry. Undo
      // it so the user's retry starts fresh. (The unique barcode+photo-set
      // index means these photos belong to this submission alone.)
      await this.discard(created).catch((cleanupError: Error) =>
        this.logger.error(
          `could not undo submission ${created.id as string}: ${cleanupError.message}`
        )
      );
      throw error;
    }
    return { submission_id: created.id as string };
  }

  private async discard(submission: SubmissionDocument): Promise<void> {
    await this.submissions.deleteOne({ _id: submission._id }).exec();
    await Promise.all(
      submission.photo_keys.map((key) => this.storage.deleteLabelPhoto(key))
    );
  }

  async getStatus(
    id: string,
    userId: string
  ): Promise<SubmissionStatusResponse> {
    const submission = await this.submissions.findById(id).exec();
    if (!submission || String(submission.user_id) !== userId) {
      throw new NotFoundException("Submission not found");
    }
    return {
      status: submission.status,
      // Set early as a retry checkpoint; only meaningful once read.
      product_version_id:
        submission.product_version_id && submission.status !== "processing"
          ? String(submission.product_version_id)
          : undefined,
    };
  }
}
