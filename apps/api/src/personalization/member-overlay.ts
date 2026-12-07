import type {
  FlagReason,
  HealthConditionCode,
  UncheckedReason,
} from "@foodscanner/shared";
import type { TFunction } from "i18next";
import type { Severity } from "../database/schemas/rule-set.schema";
import { worstSeverity } from "../scoring/evaluate-rules";
import type { NutritionFact } from "./member-overlay.types";

/**
 * What one member-specific check (their conditions, their allergies) adds
 * on top of the general verdict: its severity and finished reasons.
 * buildVerdictReasons merges these with the general flags and orders them.
 */
export type MemberOverlay = {
  severity: Severity;
  flags: FlagReason[];
  unchecked: UncheckedReason[];
  /** Topics checked and passed for them ("What we checked"). */
  checked: TopicCheck[];
  /** Topics flagged for them — these never show as checked. */
  flaggedTopics: string[];
};

/** One passed check, before grouping: topic "Sugar", for "diabetes". */
export type TopicCheck = { topic: string; for?: string };

export function combineOverlays(...overlays: MemberOverlay[]): MemberOverlay {
  return {
    severity: worstSeverity(overlays.map((overlay) => overlay.severity)),
    flags: overlays.flatMap((overlay) => overlay.flags),
    unchecked: overlays.flatMap((overlay) => overlay.unchecked),
    checked: overlays.flatMap((overlay) => overlay.checked),
    flaggedTopics: overlays.flatMap((overlay) => overlay.flaggedTopics),
  };
}

/**
 * What a rule is about, as one word for "What we checked". Ingredient rules
 * are named by their own label ("Palm oil"), so different ones stay apart.
 */
export function checkTopic(
  field: string,
  t: TFunction,
  label?: string
): string {
  const known = NUTRITION_FACTS[field];
  if (known) {
    return t(`facts.${known.words}.topic`);
  }
  const name = label?.trim() || factName(field, t);
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/**
 * A check we couldn't do. Its chip names the topic — "Sugar not checked" —
 * never the problem it would have flagged ("Too sweet…"), which we couldn't
 * confirm.
 */
export function uncheckedReason(
  text: string,
  ruleId: string,
  topic: string,
  t: TFunction
): UncheckedReason {
  return {
    kind: "unchecked",
    label: t("notChecked", { topic }),
    topic,
    text,
    rule_id: ruleId,
  };
}

/**
 * Everything we say about each nutrition fact, in one place: its topic in
 * "What we checked", its name inside a sentence, and (for sugar and salt)
 * the unit better-options meters use.
 */
export const NUTRITION_FACTS: Record<string, NutritionFact> = {
  sugar_per_100g: { words: "sugar", unit: "g" },
  sugar_per_100ml: { words: "sugar", unit: "g" },
  sodium_per_100g: { words: "salt", unit: "mg" },
  sodium_per_100ml: { words: "salt", unit: "mg" },
  saturated_fat_per_100g: { words: "saturatedFat", unit: "g" },
  saturated_fat_per_100ml: { words: "saturatedFat", unit: "g" },
  // No meter: its WHO limit is 0, nothing to show a drop against.
  added_sugar_per_100g: { words: "addedSugar" },
  added_sugar_per_100ml: { words: "addedSugar" },
  additive_count: { words: "additives" },
  nova_group: { words: "processing" },
};

/** "sugar_per_100ml" -> "sugar", for plain-words gap text. */
export function factName(field: string, t: TFunction): string {
  const known = NUTRITION_FACTS[field];
  return known ? t(`facts.${known.words}.inText`) : field.replace(/_/g, " ");
}

/** A condition inside a sentence: "diabetes", "fatty liver". */
export function conditionName(code: HealthConditionCode, t: TFunction): string {
  return t(`conditions.${code}`);
}
