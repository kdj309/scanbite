import type { Severity } from "../database/schemas/scoring-record.schema";
import type {
  ProductForm,
  RuleOperator,
} from "../database/schemas/rule-set.schema";
import type { PassedRulesProduct } from "./evaluate-rules.types";

export const SEVERITY_RANK: Record<Severity, number> = {
  green: 0,
  yellow: 1,
  red: 2,
};

export type RuleInput = {
  id: string;
  field: string;
  operator: RuleOperator;
  threshold?: number;
  value?: unknown;
  severity: Severity;
  reason?: string;
  /** Short chip text, e.g. "High sugar". */
  label?: string;
  /** Scopes this rule to solid or liquid products; omitted/"any" = both. */
  applies_to?: ProductForm;
  /** Scopes this rule to these stored categories (the `category` fact,
   *  lower case); omitted = every category. */
  categories?: string[];
};

/**
 * A rule scoped to another product form (a per-100ml liquid rule on a solid
 * snack) or another kind of food (WHO's biscuit limit on a drink) isn't a
 * data gap — it never applied in the first place, so it must be skipped
 * entirely, not reported as breakdown OR unevaluated.
 */
export function ruleApplies(
  rule: Pick<RuleInput, "applies_to" | "categories">,
  facts: Record<string, unknown>
): boolean {
  const form = rule.applies_to;
  if (form && form !== "any" && form !== facts.product_form) {
    return false;
  }
  if (rule.categories?.length) {
    return rule.categories.includes(String(facts.category));
  }
  return true;
}

export type ScoringBreakdownItem = {
  rule_id: string;
  field: string;
  matched_value: unknown;
  severity: Severity;
  reason: string;
};

/** A rule whose fact was missing — could not be checked at all, distinct
 *  from a rule that WAS checked and simply didn't match. */
export type UnevaluatedRule = {
  rule_id: string;
  field: string;
  reason: string;
};

export type EvaluationResult = {
  severity: Severity;
  breakdown: ScoringBreakdownItem[];
  unevaluated: UnevaluatedRule[];
};

export function worstSeverity(severities: Severity[]): Severity {
  let worst: Severity = "green";
  for (const severity of severities) {
    if (SEVERITY_RANK[severity] > SEVERITY_RANK[worst]) {
      worst = severity;
    }
  }
  return worst;
}

export function escalateOneLevel(severity: Severity): Severity {
  if (severity === "green") {
    return "yellow";
  }
  if (severity === "yellow") {
    return "red";
  }
  return "red";
}

/** A number, or a numeric string as some nutrition values are stored. */
export function asNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

export function readFact(
  facts: Record<string, unknown>,
  field: string
): unknown {
  return facts[field];
}

export type RuleCheckResult = "matched" | "not_matched" | "inapplicable";

/**
 * Three-state check.
 * "inapplicable" means the fact needed to evaluate this rule was missing —
 * this must NOT be treated the same as "checked, and it's fine."
 */
export function checkOperator(
  operator: RuleOperator,
  fact: unknown,
  threshold: number | undefined,
  value: unknown
): RuleCheckResult {
  if (operator === "contains") {
    // An empty/missing array for a "contains" check is a legitimate
    // not_matched, not a data gap — ingredient-resolution confidence
    // (facts.ts / confidenceForVersion) already covers "we're not sure
    // what's in this product" as its own, separate signal.
    const needle = String(value ?? "");
    if (Array.isArray(fact)) {
      return fact.map((item) => String(item)).includes(needle)
        ? "matched"
        : "not_matched";
    }
    if (typeof fact === "string") {
      return fact.includes(needle) ? "matched" : "not_matched";
    }
    return "not_matched";
  }

  if (fact === undefined || fact === null) {
    return "inapplicable";
  }

  const left = asNumber(fact);
  const right =
    threshold !== undefined && Number.isFinite(threshold)
      ? threshold
      : asNumber(value);

  if (left === undefined) {
    return "inapplicable";
  }
  if (right === undefined) {
    // Rules only come from our seeds, so this is our bug — fail loudly
    // rather than quietly passing the product as Safe.
    throw new Error(`Rule with "${operator}" has no number to compare`);
  }

  switch (operator) {
    case ">":
      return left > right ? "matched" : "not_matched";
    case ">=":
      return left >= right ? "matched" : "not_matched";
    case "<":
      return left < right ? "matched" : "not_matched";
    case "<=":
      return left <= right ? "matched" : "not_matched";
    case "==":
      return left === right ? "matched" : "not_matched";
    default:
      return "not_matched";
  }
}

function defaultReason(rule: RuleInput): string {
  const rhs =
    rule.threshold !== undefined ? String(rule.threshold) : String(rule.value);
  return `${rule.field} ${rule.operator} ${rhs}`;
}

export function evaluateRules(
  facts: Record<string, unknown>,
  rules: RuleInput[]
): EvaluationResult {
  const breakdown: ScoringBreakdownItem[] = [];
  const unevaluated: UnevaluatedRule[] = [];

  for (const rule of rules) {
    if (!ruleApplies(rule, facts)) {
      continue;
    }
    const matchedValue = readFact(facts, rule.field);
    const result = checkOperator(
      rule.operator,
      matchedValue,
      rule.threshold,
      rule.value
    );

    if (result === "matched") {
      breakdown.push({
        rule_id: rule.id,
        field: rule.field,
        matched_value: matchedValue,
        severity: rule.severity,
        reason: rule.reason?.trim() ? rule.reason : defaultReason(rule),
      });
    } else if (result === "inapplicable") {
      unevaluated.push({
        rule_id: rule.id,
        field: rule.field,
        reason: `${rule.field} unknown — could not evaluate this check`,
      });
    }
  }

  return {
    severity: worstSeverity(breakdown.map((item) => item.severity)),
    breakdown,
    unevaluated,
  };
}

export type PassedRule = { rule_id: string; field: string; label?: string };

/**
 * Rules that applied to this product and passed: not matched, and not
 * skipped for a missing fact. (Rules for another product form or kind of
 * food never applied, so they didn't pass either.)
 */
export function passedRules(
  rules: RuleInput[],
  evaluation: Pick<EvaluationResult, "breakdown" | "unevaluated">,
  product: PassedRulesProduct
): PassedRule[] {
  const notPassed = new Set([
    ...evaluation.breakdown.map((item) => item.rule_id),
    ...evaluation.unevaluated.map((item) => item.rule_id),
  ]);
  return rules
    .filter((rule) => ruleApplies(rule, product.facts))
    .filter((rule) => !notPassed.has(rule.id))
    .filter(
      (rule) =>
        product.allIngredientsRecognised || rule.field !== "ingredient_category"
    )
    .map((rule) => ({
      rule_id: rule.id,
      field: rule.field,
      label: rule.label,
    }));
}
