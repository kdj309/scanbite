import type {
  AllergenCode,
  FlagReason,
  UncheckedReason,
} from "@foodscanner/shared";
import type { TFunction } from "i18next";
import {
  uncheckedReason,
  type MemberOverlay,
  type TopicCheck,
} from "../personalization/member-overlay";
import type { AllergenEvidence } from "./allergen-evidence";

/**
 * A member's allergies against one product:
 *  - contains or may contain one of them -> Avoid (cross-contact counts:
 *    decided 2026-10-07, strict);
 *  - no ingredient list -> "couldn't check", and never Safe.
 * A "may contain" nobody recorded can't be detected; the app reminds
 * allergic members to check the pack for it.
 */
export function applyAllergies(
  allergies: AllergenCode[],
  evidence: AllergenEvidence,
  t: TFunction
): MemberOverlay {
  const flags: FlagReason[] = [];
  const unchecked: UncheckedReason[] = [];
  const checked: TopicCheck[] = [];
  const flaggedTopics: string[] = [];

  for (const code of allergies) {
    const name = t(`allergens.${code}`);
    const topic = name;
    const finding = evidence.findings[code];
    if (finding) {
      flaggedTopics.push(topic);
    } else if (evidence.hasIngredientList) {
      checked.push({ topic, for: t("allergy") });
    }
    if (finding?.presence === "contains") {
      flags.push({
        kind: "flag",
        severity: "red",
        label: t("allergen.contains", { name }),
        text: finding.ingredient
          ? t("allergen.containsIn", { name, ingredient: finding.ingredient })
          : t("allergen.containsDeclared", { name }),
        rule_id: `allergen_${code}`,
      });
    } else if (finding?.presence === "may_contain") {
      flags.push({
        kind: "flag",
        severity: "red",
        label: t("allergen.mayContain", { name }),
        text: t("allergen.mayContainText", { name }),
        rule_id: `allergen_${code}_may_contain`,
      });
    } else if (!evidence.hasIngredientList) {
      unchecked.push(
        uncheckedReason(
          t("allergen.noIngredients", { name }),
          `allergen_${code}`,
          topic,
          t
        )
      );
    }
  }

  return {
    // Something couldn't be checked: Caution at best, never Safe.
    severity: flags.length ? "red" : unchecked.length ? "yellow" : "green",
    flags,
    unchecked,
    checked,
    flaggedTopics,
  };
}
