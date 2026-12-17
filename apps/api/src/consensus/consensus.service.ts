import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { InjectConnection, InjectModel } from "@nestjs/mongoose";
import type { ClientSession } from "mongoose";
import { Connection, Model, Types } from "mongoose";
import { withTransactionFallback } from "../common/with-transaction";
import { Product, ProductDocument } from "../database/schemas/product.schema";
import {
  ProductVersion,
  ProductVersionDocument,
} from "../database/schemas/product-version.schema";
import { fillsNoResult, shouldAutoPromote } from "./conflict";
import type { IncomingPackRead, PackRead } from "./conflict.types";

export type PromoteResult =
  | { promoted: true; productVersionId: string }
  | {
      promoted: false;
      productVersionId: string;
      reason: "needs_review" | "superseded" | "rejected";
    };

/** How sure the label read was; a version with no score counts as unsure. */
function confidenceOf(version: ProductVersion): number {
  return version.extraction_confidence ?? 0;
}

function packRead(version: ProductVersion): PackRead {
  return {
    ingredientCount: version.ingredients.length,
    brand: version.brand,
    name: version.name,
  };
}

/** See fillsNoResult: new photos of a live product that had no ingredients. */
function replacesNoResult(
  live: ProductVersion | null,
  incoming: ProductVersion
): boolean {
  if (live === null) return false;
  const read: IncomingPackRead = {
    ...packRead(incoming),
    extractionConfidence: confidenceOf(incoming),
  };
  return fillsNoResult(packRead(live), read);
}

/** The live/pending state changed between our read and our write. */
class PromotionRaceError extends Error {}

/**
 * Lost a race with a concurrent promotion of the same barcode: our
 * conditional update matched nothing, the one-live-per-barcode index
 * rejected us (11000), or the transaction hit a write conflict.
 */
function isPromotionRace(error: unknown): boolean {
  if (error instanceof PromotionRaceError) return true;
  const e = error as {
    code?: number;
    errorLabels?: string[];
    hasErrorLabel?: (label: string) => boolean;
  };
  return (
    e?.code === 11000 ||
    e?.code === 112 ||
    e?.hasErrorLabel?.("TransientTransactionError") === true ||
    e?.errorLabels?.includes("TransientTransactionError") === true
  );
}

@Injectable()
export class ConsensusService {
  private readonly logger = new Logger(ConsensusService.name);

  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(ProductVersion.name)
    private readonly versions: Model<ProductVersionDocument>,
    @InjectModel(Product.name)
    private readonly products: Model<ProductDocument>
  ) {}

  /**
   * Promotes a pending version if eligible. If a concurrent promotion of
   * the same barcode wins the race, the decision is made once more against
   * the version that is now live (usually: leave this one for review).
   */
  async promoteIfEligible(productVersionId: string): Promise<PromoteResult> {
    try {
      return await this.decideAndPromote(productVersionId);
    } catch (error) {
      if (!isPromotionRace(error)) throw error;
      this.logger.log(
        `Promotion of ${productVersionId} raced another; deciding again`
      );
      return this.decideAndPromote(productVersionId);
    }
  }

  /**
   * An admin approved a pending version: it goes live whatever its
   * confidence, replacing the current live version. Retried once if a
   * concurrent promotion of the barcode wins the race.
   */
  async promoteApproved(productVersionId: string): Promise<void> {
    const attempt = async () => {
      const version = await this.versions.findById(productVersionId).exec();
      if (!version) throw new NotFoundException("Product version not found");
      if (version.status !== "pending") {
        throw new ConflictException(
          `Version is ${version.status}, not pending`
        );
      }
      const live = await this.versions
        .findOne({ barcode: version.barcode, status: "live" })
        .exec();
      await this.promoteVersion(version, live);
    };
    try {
      await attempt();
    } catch (error) {
      if (!isPromotionRace(error)) throw error;
      await attempt();
    }
  }

  private async decideAndPromote(
    productVersionId: string
  ): Promise<PromoteResult> {
    const version = await this.versions.findById(productVersionId).exec();
    if (!version) {
      throw new NotFoundException("Product version not found");
    }
    if (version.status === "live") {
      return { promoted: true, productVersionId };
    }
    if (version.status === "rejected") {
      // An admin turned this read down while its promote job waited.
      return { promoted: false, productVersionId, reason: "rejected" };
    }
    if (version.status === "superseded") {
      // Another submission already won the promotion race for this barcode;
      // there is a live version, just not this one — nothing for a human to review.
      return {
        promoted: false,
        productVersionId,
        reason: "superseded",
      };
    }

    const live = await this.versions
      .findOne({ barcode: version.barcode, status: "live" })
      .exec();
    // v1: this submission's vision confidence only — not corroboration count
    // or independent submitters (HLD §6c). See shouldAutoPromote.
    const eligible = shouldAutoPromote({
      hasLiveVersion: live !== null,
      extractionConfidence: confidenceOf(version),
      fillsNoResult: replacesNoResult(live, version),
    });
    if (!eligible) {
      this.logger.log(`Leaving version ${productVersionId} pending for review`);
      return { promoted: false, productVersionId, reason: "needs_review" };
    }

    await this.promoteVersion(version, live);
    return { promoted: true, productVersionId };
  }

  private promoteVersion(
    pending: ProductVersionDocument,
    live: ProductVersionDocument | null
  ): Promise<void> {
    return withTransactionFallback(this.connection, (session) =>
      this.applyPromotion(pending, live, session)
    );
  }

  /**
   * Each write only applies if the state is still what we read: the old
   * live version is still live and ours is still pending. Otherwise (or if
   * the unique index rejects a second live version) the transaction aborts.
   */
  private async applyPromotion(
    pending: ProductVersionDocument,
    live: ProductVersionDocument | null,
    session?: ClientSession
  ): Promise<void> {
    const opts = session ? { session } : {};
    if (live) {
      const superseded = await this.versions
        .updateOne(
          { _id: live._id, status: "live" },
          { $set: { status: "superseded" } },
          opts
        )
        .exec();
      if (superseded.matchedCount !== 1) throw new PromotionRaceError();
    }
    try {
      const promoted = await this.versions
        .updateOne(
          { _id: pending._id, status: "pending" },
          { $set: { status: "live" } },
          opts
        )
        .exec();
      if (promoted.matchedCount !== 1) throw new PromotionRaceError();
    } catch (error) {
      // In a transaction the abort undoes the supersede. Without one (local
      // single-node Mongo only), undo it here so the barcode keeps a live
      // version.
      if (!session && live) {
        await this.versions
          .updateOne(
            { _id: live._id, status: "superseded" },
            { $set: { status: "live" } }
          )
          .exec()
          .catch(() => undefined);
      }
      throw error;
    }
    await this.products
      .updateOne(
        { _id: pending.product_id },
        { $set: { current_version_id: pending._id as Types.ObjectId } },
        opts
      )
      .exec();
  }
}
