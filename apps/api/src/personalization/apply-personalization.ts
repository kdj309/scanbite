import type { FlagReason, UncheckedReason } from "@foodscanner/shared";
import {
  asNumber,
  checkOperator,
  escalateOneLevel,
  type RuleCheckResult,
  readFact,
  ruleApplies,
  worstSeverity,
} from "../scoring/evaluate-rules";
import {
  checkTopic,
  conditionName,
  factName,
  uncheckedReason,
  type MemberOverlay,
  type TopicCheck,
} from "./member-overlay";
import type {
  ApplyPersonalizationInput,
  ConditionGap,
  PersonalizationRuleInput,
} from "./personalization.types";

export function applyPersonalization(
  input: ApplyPersonalizationInput
): MemberOverlay {
  const flags: FlagReason[] = [];
  const checked: TopicCheck[] = [];
  const flaggedTopics: string[] = [];
  // Several conditions can share a topic (salt for BP, heart and kidneys):
  // one "not checked" per topic naming all of them, and one flag per topic.
  const gaps = new Map<string, ConditionGap>();
  const { t } = input;

  for (const rule of input.rules) {
    if (!input.memberConditions.includes(rule.condition)) {
      continue; // rule doesn't apply to this member at all — not a data gap
    }
    if (!ruleApplies(rule, input.facts)) {
      continue; // e.g. the per-100g sugar rule on a drink — its twin covers it
    }
    const fact = readFact(input.facts, rule.field);
    const checkedResult = checkOperator(
      rule.operator,
      fact,
      rule.threshold,
      rule.value
    );
    const result = settleFromLabel(rule, checkedResult, input.facts);
    // Ingredient rules are named by their label ("Hydrogenated fat").
    const topic = checkTopic(rule.field, t, rule.label);

    if (result === "inapplicable") {
      // This condition DOES apply to the member, and we genuinely could
      // not check whether it should have escalated — so for them it can't
      // be Safe (Caution at best, like an allergy we couldn't check).
      const gap = gaps.get(topic) ?? {
        field: rule.field,
        // An ingredient rule's own name ("hydrogenated fat"), not its field.
        fact:
          rule.field === "ingredient_category" && rule.label?.trim()
            ? rule.label.trim().toLowerCase()
            : factName(rule.field, t),
        ruleId: rule.id,
        conditions: [],
      };
      const name = conditionName(rule.condition, t);
      if (!gap.conditions.includes(name)) {
        gap.conditions.push(name);
      }
      gaps.set(topic, gap);
      continue;
    }

    if (result !== "matched") {
      checked.push({ topic, for: conditionName(rule.condition, t) });
      continue;
    }
    if (flaggedTopics.includes(topic)) {
      continue; // same escalation from the same base — one flag says it
    }
    flaggedTopics.push(topic);

    // "escalate one level" is the only effect. The reason carries the level
    // it escalated to, so it can be the main reason for the verdict it
    // caused — and every escalation gets one.
    flags.push({
      kind: "flag",
      severity: escalateOneLevel(input.base.severity),
      label: rule.label?.trim() || t("flagged"),
      text: rule.message,
      rule_id: rule.id,
      field: rule.field,
    });
  }

  const unchecked: UncheckedReason[] = [...gaps].map(([topic, gap]) =>
    uncheckedReason(
      t("couldntCheckFor", {
        fact: gap.fact,
        conditions: listInWords(gap.conditions, t("and")),
      }),
      gap.ruleId,
      topic,
      t
    )
  );

  return {
    severity: worstSeverity([
      input.base.severity,
      ...flags.map((flag) => flag.severity),
      ...(unchecked.length ? (["yellow"] as const) : []),
    ]),
    flags,
    unchecked,
    checked,
    flaggedTopics,
  };
}

/**
 * What the rest of the label settles about a check:
 * - Added sugar not given, but total sugar is at or under the limit: added
 *   sugar can't be over it (it's part of the total), so it passed.
 * - "No vanaspati" means nothing when no ingredient list was read.
 */
function settleFromLabel(
  rule: Pick<PersonalizationRuleInput, "field" | "threshold">,
  result: RuleCheckResult,
  facts: Record<string, unknown>
): RuleCheckResult {
  if (result === "inapplicable" && rule.field.startsWith("added_sugar_")) {
    const total = asNumber(
      facts[rule.field.replace(/^added_sugar_/, "sugar_")]
    );
    return total !== undefined &&
      rule.threshold !== undefined &&
      total <= rule.threshold
      ? "not_matched"
      : result;
  }
  if (
    result === "not_matched" &&
    rule.field === "ingredient_category" &&
    facts.ingredients_listed === false
  ) {
    return "inapplicable";
  }
  return result;
}

/** ["hypertension", "heart disease", "x"] -> "hypertension, heart disease and x". */
function listInWords(items: string[], and: string): string {
  return items.length > 1
    ? `${items.slice(0, -1).join(", ")} ${and} ${items[items.length - 1]}`
    : (items[0] ?? "");
}
