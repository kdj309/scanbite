import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type {
  CreateScanRequest,
  CreateScanResponse,
  ListScansQuery,
  ListScansResponse,
  ProductFoundResponse,
} from "@foodscanner/shared";
import { FilterQuery, Model, PipelineStage, Types } from "mongoose";
import type { RequestUser } from "../auth/auth.types";
import {
  ProductVersion,
  ProductVersionDocument,
} from "../database/schemas/product-version.schema";
import { Scan, ScanDocument } from "../database/schemas/scan.schema";
import { HouseholdService } from "../household/household.service";
import type { Severity } from "../database/schemas/scoring-record.schema";
import {
  HouseholdVerdictService,
  type HouseholdProductVerdict,
} from "../personalization/household-verdict.service";
import type {
  LabelFacts,
  SubmissionDocument,
} from "../database/schemas/submission.schema";
import { ProductsService } from "../products/products.service";
import { ProductSummaryService } from "../product-versions/product-summary";
import { LabelChecksService } from "../submissions/label-checks.service";
import { serializeScan } from "./serialize-scan";
import type { ScanRecordInput } from "./scans.types";

@Injectable()
export class ScansService {
  constructor(
    @InjectModel(Scan.name) private readonly scans: Model<ScanDocument>,
    @InjectModel(ProductVersion.name)
    private readonly versions: Model<ProductVersionDocument>,
    private readonly household: HouseholdService,
    private readonly householdVerdicts: HouseholdVerdictService,
    private readonly products: ProductsService,
    private readonly summaries: ProductSummaryService,
    private readonly labelChecks: LabelChecksService
  ) {}

  /**
   * A scan: looks the product up (importing from Open Food Facts on first
   * sight), records what each member was shown at this moment — an audit
   * entry, never re-scored — and returns the verdict to display, so the
   * scanner makes one call. `member_id` omitted = scanned for everyone.
   */
  async create(
    user: RequestUser,
    body: CreateScanRequest
  ): Promise<CreateScanResponse> {
    const forMember = body.member_id
      ? await this.household.requireOwnedMember(user.userId, body.member_id)
      : null;
    const version = await this.products.resolveLive(body.barcode, user.userId);
    const verdict = version
      ? await this.householdVerdicts.forVersion(
          version,
          user.userId,
          user.language
        )
      : null;

    const scan = await this.record({
      userId: user.userId,
      forMemberId: forMember?.id as string | undefined,
      barcode: body.barcode,
      labelCheckId: null,
      productVersionId: version?._id ?? null,
      verdict,
    });
    return {
      scan_id: scan.id as string,
      result: verdict?.response ?? { found: false },
    };
  }

  /**
   * A label check's Recent scans entry, made by the worker once its label
   * is read — so it's there even if the app was closed meanwhile (there's
   * no barcode to scan again).
   */
  async recordLabelCheck(
    check: SubmissionDocument & { label_facts: LabelFacts }
  ): Promise<void> {
    const userId = String(check.user_id);
    // Taken again: the earlier check of this pack goes first (photos, what
    // was read, its row), so Recent scans shows it once, and a retry of
    // this job can't record the new row twice. Only the owner's.
    const replaced = check.replaces_label_check_id;
    if (replaced && !replaced.equals(check._id as Types.ObjectId)) {
      await this.labelChecks.delete(replaced, userId);
    }
    const verdict = await this.householdVerdicts.forLabelCheck(
      check.id as string,
      check.label_facts,
      userId,
      SEVERITIES_ONLY
    );
    await this.record({
      userId,
      forMemberId: check.for_member_id
        ? String(check.for_member_id)
        : undefined,
      barcode: null,
      labelCheckId: check._id as Types.ObjectId,
      productVersionId: null,
      verdict,
    });
  }

  /**
   * Consent withdrawn (design 13b): past scans keep their rows but not what
   * each person was shown, which came from their health info. Each is
   * re-checked for the family as it is now (no health info), so the row
   * shows the general verdict. Runs after the health info is cleared.
   */
  async forgetPersonalVerdicts(userId: string): Promise<void> {
    const scans = await this.scans
      .find({ user_id: new Types.ObjectId(userId), found: true })
      .exec();
    const general = new Map<string, HouseholdProductVerdict | null>();
    for (const scan of scans) {
      const key = String(scan.product_version_id ?? scan.label_check_id);
      if (!general.has(key)) {
        general.set(key, await this.generalVerdict(scan, userId));
      }
      const verdict = general.get(key) ?? null;
      await this.scans
        .updateOne(
          { _id: scan._id },
          {
            $set: verdict
              ? {
                  severity: verdict.response.overall.severity,
                  verdicts: memberVerdicts(verdict),
                }
              : { verdicts: [] },
          }
        )
        .exec();
    }
  }

  /** Today's verdict for a scanned product or label check; null if it's gone. */
  private async generalVerdict(
    scan: ScanDocument,
    userId: string
  ): Promise<HouseholdProductVerdict | null> {
    if (scan.product_version_id) {
      const version = await this.versions
        .findById(scan.product_version_id)
        .exec();
      return version
        ? this.householdVerdicts.forVersion(version, userId, SEVERITIES_ONLY)
        : null;
    }
    if (scan.label_check_id) {
      const check = await this.labelChecks
        .findReady(String(scan.label_check_id), userId)
        .catch((error: unknown) => {
          if (error instanceof NotFoundException) return null;
          throw error;
        });
      return check
        ? this.householdVerdicts.forLabelCheck(
            check.id as string,
            check.label_facts,
            userId,
            SEVERITIES_ONLY
          )
        : null;
    }
    return null;
  }

  private record(input: ScanRecordInput): Promise<ScanDocument> {
    const { verdict } = input;
    return this.scans.create({
      user_id: new Types.ObjectId(input.userId),
      member_id: input.forMemberId
        ? new Types.ObjectId(input.forMemberId)
        : null,
      barcode: input.barcode,
      label_check_id: input.labelCheckId,
      product_version_id: input.productVersionId,
      found: Boolean(verdict),
      severity: verdict
        ? severityFor(verdict.response, input.forMemberId)
        : null,
      verdicts: verdict ? memberVerdicts(verdict) : [],
      rule_set_version: verdict?.ruleSetVersion ?? null,
    });
  }

  /**
   * Removes a Recent scans row for good. A product row takes all of this
   * user's scans of it (or an older one would show again); the product
   * stays in the catalog. A label check is this user's alone, so it goes
   * whole: photos, what was read, and its scans.
   */
  async remove(user: RequestUser, scanId: string): Promise<void> {
    const scan = Types.ObjectId.isValid(scanId)
      ? await this.scans.findOne({ _id: scanId, user_id: user.userId }).exec()
      : null;
    if (!scan) {
      throw new NotFoundException("Scan not found");
    }
    if (scan.label_check_id) {
      await this.labelChecks.delete(scan.label_check_id, user.userId);
      return;
    }
    await this.scans
      .deleteMany({ user_id: user.userId, barcode: scan.barcode })
      .exec();
  }

  /** Household recents (Home), newest first. */
  listForHousehold(
    user: RequestUser,
    query: ListScansQuery
  ): Promise<ListScansResponse> {
    return this.page(user, { user_id: new Types.ObjectId(user.userId) }, query);
  }

  /** Scans made for one member. */
  async listForMember(
    user: RequestUser,
    memberId: string,
    query: ListScansQuery
  ): Promise<ListScansResponse> {
    await this.household.requireOwnedMember(user.userId, memberId);
    return this.page(user, { member_id: new Types.ObjectId(memberId) }, query);
  }

  /**
   * Recent scans: each product once, at its latest scan, and only products
   * we found (a miss has no result to open). The full log stays stored.
   */
  private async page(
    user: RequestUser,
    filter: FilterQuery<ScanDocument>,
    query: ListScansQuery
  ): Promise<ListScansResponse> {
    const limit = query.limit ?? 20;
    const match: FilterQuery<ScanDocument> = { ...filter, found: true };
    if (query.from || query.to) {
      match.created_at = {};
      if (query.from) {
        match.created_at.$gte = new Date(query.from);
      }
      if (query.to) {
        match.created_at.$lte = new Date(query.to);
      }
    }
    const pipeline: PipelineStage[] = [
      { $match: match },
      { $sort: { created_at: -1, _id: -1 } },
      {
        $group: {
          _id: { $ifNull: ["$barcode", "$label_check_id"] },
          latest: { $first: "$$ROOT" },
        },
      },
      { $replaceRoot: { newRoot: "$latest" } },
    ];
    // After grouping, so an older scan of a product already listed can't
    // bring it back on the next page.
    if (query.cursor && Types.ObjectId.isValid(query.cursor)) {
      const cursor = await this.scans.findById(query.cursor).exec();
      if (cursor) {
        pipeline.push({
          $match: {
            $or: [
              { created_at: { $lt: cursor.created_at } },
              { created_at: cursor.created_at, _id: { $lt: cursor._id } },
            ],
          },
        });
      }
    }
    pipeline.push(
      { $sort: { created_at: -1, _id: -1 } },
      { $limit: limit + 1 }
    );

    const items = (await this.scans.aggregate<Scan>(pipeline).exec()).map(
      (raw) => this.scans.hydrate(raw)
    );
    const hasMore = items.length > limit;
    const page = hasMore ? items.slice(0, limit) : items;

    // One query for the whole page's products, not one per row.
    const versionIds = page
      .map((scan) => scan.product_version_id)
      .filter((id): id is Types.ObjectId => Boolean(id));
    const versions = versionIds.length
      ? await this.versions.find({ _id: { $in: versionIds } }).exec()
      : [];
    const checks = await this.labelChecks.summaries(
      page
        .map((scan) => scan.label_check_id)
        .filter((id): id is Types.ObjectId => Boolean(id)),
      user.userId
    );
    const productById = new Map([
      ...versions.map(
        (version) =>
          [String(version._id), this.summaries.summarize(version)] as const
      ),
      ...checks,
    ]);

    return {
      items: page.map((scan) =>
        serializeScan(
          scan,
          productById.get(
            String(scan.product_version_id ?? scan.label_check_id)
          ) ?? null
        )
      ),
      next_cursor: hasMore ? (page[page.length - 1].id as string) : null,
    };
  }
}

/** Recent scans keep severities, never words: any language will do. */
const SEVERITIES_ONLY = "en";

/** Every member's verdict, as a scan stores it. */
function memberVerdicts(verdict: HouseholdProductVerdict) {
  return verdict.response.members.map((member) => ({
    member_id: new Types.ObjectId(member.member_id),
    severity: member.verdict.severity,
  }));
}

/** The verdict of whoever it was scanned for, or the overall one. */
function severityFor(
  result: ProductFoundResponse,
  memberId: string | undefined
): Severity {
  if (!memberId) {
    return result.overall.severity;
  }
  const member = result.members.find((m) => m.member_id === memberId);
  return member?.verdict.severity ?? result.overall.severity;
}
