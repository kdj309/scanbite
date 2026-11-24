import type { AppLanguage } from "@foodscanner/shared";
import { allergenEvidence } from "../allergens/allergen-evidence";
import type { ProductVersionDocument } from "../database/schemas/product-version.schema";
import { ruleWords } from "../i18n/rule-words";
import { translator } from "../i18n/i18n";
import type { ObjectiveVerdict } from "../scoring/scoring.service";
import type { PersonalizationRuleInput } from "./personalization.types";
import type { ProductContext } from "./household-verdict";

/**
 * Gathers what member verdicts need about one live product version, with
 * every rule's label and reason in `language` (the cached objective verdict
 * stays English, so one cache serves every language).
 */
export function productContext(
  version: Pick<ProductVersionDocument, "ingredients" | "declared_allergens">,
  objective: ObjectiveVerdict,
  rules: PersonalizationRuleInput[],
  language: AppLanguage
): ProductContext {
  const words = (english: string) => ruleWords(english, language);
  const optional = (english: string | undefined) =>
    english === undefined ? undefined : words(english);
  return {
    base: {
      ...objective,
      // Copied field by field: from a stored scoring record these are
      // Mongoose subdocuments, whose fields a spread doesn't copy.
      breakdown: objective.breakdown.map((item) => ({
        rule_id: item.rule_id,
        field: item.field,
        matched_value: item.matched_value,
        severity: item.severity,
        reason: words(item.reason),
      })),
    },
    facts: objective.facts,
    ruleLabels: Object.fromEntries(
      Object.entries(objective.rule_labels).map(([id, label]) => [
        id,
        words(label),
      ])
    ),
    basePassed: objective.passed_rules.map((rule) => ({
      ...rule,
      label: optional(rule.label),
    })),
    rules: rules.map((rule) => ({
      ...rule,
      label: optional(rule.label),
      message: words(rule.message),
    })),
    allergens: allergenEvidence({
      ingredients: version.ingredients.map((ingredient) => ingredient.raw),
      declared: version.declared_allergens,
    }),
    t: translator(language),
  };
}
