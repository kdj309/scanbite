import type { RuleInput } from "./evaluate-rules";

/**
 * WHO South-East Asia Nutrient Profile Model (2026, replacing the 2017
 * model), groups 7 and 8 (scoring/dessert-groups.ts): over a limit is "too
 * high" for that kind of dessert. Per 100 g, or per 100 ml as declared.
 * Sugar, salt and saturated fat; WHO also sets fat (8 g) and energy
 * (230 kcal), not checked here (no other rule reads them). 2026 changed
 * ice cream's sugar limit from 12 to 20 g and both groups' sodium from 100
 * to 250 mg, and added saturated fat.
 */
export const WHO_DESSERT_LIMITS = [
  {
    form: "frozen_dessert" as const,
    name: "frozen desserts",
    sugar: 20,
    sodium: 250,
    saturatedFat: 3,
  },
  {
    form: "curded_dessert" as const,
    name: "curded dairy desserts",
    sugar: 6,
    sodium: 250,
    saturatedFat: 3,
  },
];

const WHO_DESSERT_RULES: RuleInput[] = WHO_DESSERT_LIMITS.flatMap(
  ({ form, name, sugar, sodium, saturatedFat }) => {
    const limit = (what: string) =>
      `More than ${what} per 100 g: over the WHO limit for ${name}`;
    return [
      {
        id: `who_${form}_sugar`,
        label: "High sugar",
        field: "sugar_per_100g",
        operator: ">" as const,
        threshold: sugar,
        severity: "yellow" as const,
        reason: limit(`${sugar} g sugar`),
        applies_to: form,
      },
      {
        id: `who_${form}_sodium`,
        label: "High salt",
        field: "sodium_per_100g",
        operator: ">" as const,
        threshold: sodium,
        severity: "yellow" as const,
        reason: limit(`${sodium} mg sodium`),
        applies_to: form,
      },
      {
        id: `who_${form}_saturated_fat`,
        label: "High saturated fat",
        field: "saturated_fat_per_100g",
        operator: ">" as const,
        threshold: saturatedFat,
        severity: "yellow" as const,
        reason: limit(`${saturatedFat} g saturated fat`),
        applies_to: form,
      },
    ];
  }
);

/** HLD §6b illustration rows, plus the WHO dessert limits — evaluator
 *  tests and the dev rule_set seed. */
export const HLD_EXAMPLE_RULES: RuleInput[] = [
  {
    id: "sugar_uk_fop",
    label: "Very high sugar",
    field: "sugar_per_100g",
    operator: ">",
    threshold: 22.5,
    severity: "red",
    reason: "More than 22.5 g sugar per 100 g: very high",
    applies_to: "solid",
  },
  {
    id: "fssai_cannot_claim_low_sugar",
    label: "High sugar",
    field: "sugar_per_100g",
    operator: ">",
    threshold: 5,
    severity: "yellow",
    reason: "More than 5 g sugar per 100 g: too much to be called low sugar",
    applies_to: "solid",
  },
  {
    id: "fssai_cannot_claim_low_sodium",
    label: "High salt",
    field: "sodium_per_100g",
    operator: ">",
    threshold: 120,
    severity: "yellow",
    reason: "More than 120 mg sodium per 100 g: too much to be called low salt",
    applies_to: "solid",
  },
  {
    id: "sugar_uk_fop_liquid",
    label: "Very high sugar",
    field: "sugar_per_100ml",
    operator: ">",
    threshold: 11.25,
    severity: "red",
    reason: "More than 11.25 g sugar per 100 ml: very high for a drink",
    applies_to: "liquid",
  },
  {
    id: "fssai_cannot_claim_low_sugar_liquid",
    label: "High sugar",
    field: "sugar_per_100ml",
    operator: ">",
    threshold: 2.5,
    severity: "yellow",
    reason:
      "More than 2.5 g sugar per 100 ml: too much for a drink to be called low sugar",
    applies_to: "liquid",
  },
  {
    id: "fssai_cannot_claim_low_sodium_liquid",
    label: "High salt",
    field: "sodium_per_100ml",
    operator: ">",
    threshold: 120,
    severity: "yellow",
    reason:
      "More than 120 mg sodium per 100 ml: too much for a drink to be called low salt",
    applies_to: "liquid",
  },
  {
    id: "palm_oil",
    label: "Palm oil",
    field: "ingredient_category",
    operator: "contains",
    value: "palm_oil",
    severity: "yellow",
    reason: "Contains palm oil",
  },
  {
    id: "additives",
    label: "Many additives",
    field: "additive_count",
    operator: ">=",
    threshold: 4,
    severity: "yellow",
    reason: "4 or more additives",
  },
  {
    id: "nova4",
    label: "Ultra-processed",
    field: "nova_group",
    operator: "==",
    value: 4,
    severity: "yellow",
    reason: "Made with ingredients you wouldn't use cooking at home",
  },
  ...WHO_DESSERT_RULES,
];
