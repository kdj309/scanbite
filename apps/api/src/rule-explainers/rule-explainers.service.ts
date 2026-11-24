import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type {
  ListRuleExplainersQuery,
  ListRuleExplainersResponse,
} from "@foodscanner/shared";
import { Model } from "mongoose";
import type { RequestUser } from "../auth/auth.types";
import {
  RuleExplainer,
  type RuleExplainerDocument,
} from "../database/schemas/rule-explainer.schema";
import { HouseholdService } from "../household/household.service";

@Injectable()
export class RuleExplainersService {
  constructor(
    @InjectModel(RuleExplainer.name)
    private readonly explainers: Model<RuleExplainerDocument>,
    private readonly household: HouseholdService
  ) {}

  async list(
    user: RequestUser,
    query: ListRuleExplainersQuery
  ): Promise<ListRuleExplainersResponse> {
    const ids = [
      ...new Set(
        query.ids
          .split(",")
          .map((id) => id.trim())
          .filter(Boolean)
      ),
    ];
    const member = await this.household.resolveMemberId(
      user.userId,
      query.member_id,
      user.defaultMemberId
    );
    const memberConditions = member.conditions ?? [];

    const docs = await this.explainers.find({ rule_ids: { $in: ids } }).exec();

    return {
      items: docs.map((doc) => {
        const words =
          user.language === "en"
            ? undefined
            : doc.translations?.[user.language];
        const variant = doc.condition_variants.find((v) =>
          memberConditions.includes(v.condition)
        );
        return {
          rule_ids: doc.rule_ids,
          title: words?.title ?? doc.title,
          explainer: words?.explainer ?? doc.explainer,
          addendum: variant
            ? (words?.addenda[variant.condition] ?? variant.addendum)
            : null,
          citations: words?.citations ?? doc.citations,
        };
      }),
    };
  }
}
