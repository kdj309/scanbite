import { Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectModel } from "@nestjs/mongoose";
import { Model, Types } from "mongoose";
import { isDuplicateKeyError } from "../../common/mongo-errors";
import type { Env } from "../../config/env";
import {
  PersonalizationRule,
  PersonalizationRuleDocument,
} from "../../database/schemas/personalization-rule.schema";
import {
  Product,
  ProductDocument,
} from "../../database/schemas/product.schema";
import {
  ProductVersion,
  ProductVersionDocument,
} from "../../database/schemas/product-version.schema";
import {
  RuleSet,
  RuleSetDocument,
} from "../../database/schemas/rule-set.schema";
import { DEV_FIXTURE_BARCODE, DEV_FIXTURE_EXTRACTION } from "./dev-fixture";
import { RETIRED_CONDITION_RULE_IDS, RETIRED_FROM } from "./condition-rules";
import { HLD_PERSONALIZATION_SEEDS, HLD_RULE_SET_SEED } from "./hld-seed";

@Injectable()
export class SeedService implements OnModuleInit {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    private readonly config: ConfigService<Env, true>,
    @InjectModel(RuleSet.name)
    private readonly ruleSets: Model<RuleSetDocument>,
    @InjectModel(PersonalizationRule.name)
    private readonly personalizationRules: Model<PersonalizationRuleDocument>,
    @InjectModel(Product.name)
    private readonly products: Model<ProductDocument>,
    @InjectModel(ProductVersion.name)
    private readonly versions: Model<ProductVersionDocument>
  ) {}

  async onModuleInit(): Promise<void> {
    const env = this.config.get("NODE_ENV", { infer: true });
    if (env !== "development") {
      return;
    }
    await this.seedRuleSets();
    await this.seedPersonalization();
    await this.seedFixtureProduct();
  }

  private async seedRuleSets(): Promise<void> {
    const result = await this.ruleSets.updateOne(
      { version: HLD_RULE_SET_SEED.version },
      { $setOnInsert: HLD_RULE_SET_SEED },
      { upsert: true }
    );
    if (result.upsertedCount) {
      this.logger.log(`Seeded rule_set version ${HLD_RULE_SET_SEED.version}`);
    }
  }

  private async seedPersonalization(): Promise<void> {
    for (const rule of HLD_PERSONALIZATION_SEEDS) {
      const result = await this.personalizationRules.updateOne(
        { id: rule.id, version: rule.version },
        { $setOnInsert: rule },
        { upsert: true }
      );
      if (result.upsertedCount) {
        this.logger.log(`Seeded personalization rule ${rule.id}`);
      }
    }
    // Rules replaced by others end; their versions stay for old verdicts.
    const retired = await this.personalizationRules.updateMany(
      { id: { $in: RETIRED_CONDITION_RULE_IDS }, effective_to: null },
      { $set: { effective_to: RETIRED_FROM } }
    );
    if (retired.modifiedCount) {
      this.logger.log(`Retired ${retired.modifiedCount} personalization rules`);
    }
  }

  private async seedFixtureProduct(): Promise<void> {
    const existing = await this.versions
      .findOne({ barcode: DEV_FIXTURE_BARCODE, status: "live" })
      .exec();
    if (existing) {
      return;
    }

    let product = await this.products
      .findOne({ barcode: DEV_FIXTURE_BARCODE })
      .exec();
    if (!product) {
      try {
        product = await this.products.create({ barcode: DEV_FIXTURE_BARCODE });
      } catch (error) {
        if (!isDuplicateKeyError(error)) {
          throw error;
        }
        product = await this.products
          .findOne({ barcode: DEV_FIXTURE_BARCODE })
          .exec();
      }
    }
    if (!product) {
      return;
    }

    // The one-live-per-barcode index must exist before two processes race
    // to create the fixture; index sync runs alongside this at boot.
    await this.versions.init().catch((error: unknown) => {
      // e.g. an old dev DB with two live versions of one barcode: seed
      // anyway; the duplicate-key guard below still applies.
      this.logger.warn(`product_versions indexes: ${String(error)}`);
    });
    const fixture = DEV_FIXTURE_EXTRACTION;
    // The API and worker may both seed at boot; the one-live-per-barcode
    // index lets only one of them create it.
    const created = await this.versions
      .create([
        {
          product_id: product._id,
          barcode: DEV_FIXTURE_BARCODE,
          name: fixture.name,
          brand: fixture.brand,
          category: fixture.category,
          ingredients: [],
          nutrition: fixture.nutrition,
          nova_group: fixture.nova_group,
          additive_count: fixture.additive_count,
          extraction_confidence: fixture.extraction_confidence,
          source: "off",
          status: "live",
        },
      ])
      .catch((error: unknown) => {
        if (isDuplicateKeyError(error)) return null;
        throw error;
      });
    if (!created) return;
    const [version] = created;
    product.current_version_id = version._id as Types.ObjectId;
    await product.save();
    this.logger.log(`Seeded fixture product barcode ${DEV_FIXTURE_BARCODE}`);
  }
}
