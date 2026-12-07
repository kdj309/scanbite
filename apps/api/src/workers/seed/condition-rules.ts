import type { HealthConditionCode } from "@foodscanner/shared";
import type { ProductForm } from "../../database/schemas/rule-set.schema";
import type { PersonalizationRuleInput } from "../../personalization/personalization.types";
import { HYDROGENATED_FAT } from "../../scoring/facts";
import {
  UNGROUPED_CATEGORIES,
  WHO_FOOD_GROUPS,
  categoriesInGroup,
  type WhoFoodGroup,
  type WhoFoodGroupId,
} from "../../scoring/who-food-groups";

/**
 * Condition rules from the sources checked 2026-12-07 (agreed with Kartik):
 * - Sugar for diabetes, weight and fatty liver (drinks only): WHO SEARO
 *   2026's sugar limit for the kind of food. Products WHO's groups don't
 *   fit (on no shelf, dals, eggs, drink powders) and salty snacks, nuts
 *   and cheese get ICMR–NIN 2024 Table 15.1's high added-sugar level.
 * - Saturated fat for high cholesterol, heart disease, weight and fatty
 *   liver: WHO SEARO 2026's limit for the kind of food.
 * - Vanaspati / hydrogenated fat for high cholesterol, heart disease and
 *   weight: ICMR–NIN 2024 says to avoid it.
 * Each one escalates a member's verdict one level, like the salt rules.
 */
const SEED = {
  version: "3",
  effective_from: new Date("2026-12-07T00:00:00.000Z"),
  effective_to: null as Date | null,
  operator: ">" as const,
  effect: "escalate one level" as const,
};

/** The old diabetes sugar rules (a 15 g line with no published source,
 *  and WHO 2017's dessert limits), closed by the seed. */
export const RETIRED_CONDITION_RULE_IDS = [
  "diabetic_sugar_escalation",
  "diabetic_sugar_escalation_liquid",
  "diabetic_sugar_escalation_frozen_dessert",
  "diabetic_sugar_escalation_curded_dessert",
];
export const RETIRED_FROM = SEED.effective_from;

type Basis = {
  applies_to: ProductForm;
  per: "_per_100g" | "_per_100ml";
  id: string;
};

const SOLID: Basis = { applies_to: "solid", per: "_per_100g", id: "" };
const LIQUID: Basis = {
  applies_to: "liquid",
  per: "_per_100ml",
  id: "_liquid",
};

/**
 * Desserts have their own form (never drinks). A drink group's limits are
 * for the drink as drunk, so only liquids: a malt powder or coffee premix
 * per 100 g of powder isn't the drink, nor is set curd. Everything else is
 * solid + drink.
 */
function bases(id: WhoFoodGroupId, group: WhoFoodGroup): Basis[] {
  if (id === "frozen_desserts") {
    return [{ applies_to: "frozen_dessert", per: "_per_100g", id: "" }];
  }
  if (id === "curded_desserts") {
    return [{ applies_to: "curded_dessert", per: "_per_100g", id: "" }];
  }
  return group.drink ? [LIQUID] : [SOLID, LIQUID];
}

/**
 * Foods WHO wants with no added sugar at all (salty snacks, nuts, cheese,
 * pickles): for these, ICMR's 3 g level, so a pinch of sugar in namkeen
 * doesn't count against it (Kartik, 2026-12-07). WHO's zero stays for
 * drinks (juice, milk drinks).
 */
const NO_ADDED_SUGAR_FOOD_CATEGORIES = (
  Object.entries(WHO_FOOD_GROUPS) as Array<[WhoFoodGroupId, WhoFoodGroup]>
)
  .filter(([, group]) => group.noAddedSugar && !group.drink)
  .flatMap(([id]) => categoriesInGroup(id));

/** Solids in a drink group (powders, set curd): the fallback's job. */
const DRINK_GROUP_CATEGORIES = (
  Object.entries(WHO_FOOD_GROUPS) as Array<[WhoFoodGroupId, WhoFoodGroup]>
)
  .filter(([, group]) => group.drink)
  .flatMap(([id]) => categoriesInGroup(id));

type Wording = { label: string; message: string };

/** Who each sugar rule is for, and what it says. */
const SUGAR_CONDITIONS: Array<{
  condition: HealthConditionCode;
  drinksOnly: boolean;
  label: string;
  /** "needs care with diabetes" */
  advice: string;
}> = [
  {
    condition: "diabetic",
    drinksOnly: false,
    label: "Too sweet for diabetes",
    advice: "needs care with diabetes",
  },
  {
    condition: "obesity",
    drinksOnly: false,
    label: "Too sweet for weight",
    advice: "not advised when managing weight",
  },
  // Liver guidelines (INASL 2023, EASL 2024) single out sugary drinks.
  {
    condition: "fatty_liver",
    drinksOnly: true,
    label: "Too sweet for fatty liver",
    advice: "liver guidelines advise against sugary drinks",
  },
];

const FAT_CONDITIONS: Array<{
  condition: HealthConditionCode;
  label: string;
  advice: string;
  vanaspati: boolean;
}> = [
  {
    condition: "dyslipidemia",
    label: "Too fatty for cholesterol",
    advice: "not advised with high cholesterol",
    vanaspati: true,
  },
  {
    condition: "cardiovascular",
    label: "Too fatty for heart health",
    advice: "not advised with heart disease",
    vanaspati: true,
  },
  {
    condition: "obesity",
    label: "Too fatty for weight",
    advice: "not advised when managing weight",
    vanaspati: true,
  },
  {
    condition: "fatty_liver",
    label: "Too fatty for fatty liver",
    advice: "not advised with fatty liver",
    vanaspati: false,
  },
];

function groupRules(
  condition: HealthConditionCode,
  kind: "sugar" | "added_sugar" | "saturated_fat",
  group: WhoFoodGroupId,
  threshold: number,
  wording: Wording
) {
  return bases(group, WHO_FOOD_GROUPS[group]).map((basis) => ({
    ...SEED,
    ...wording,
    id: `${condition}_who_${kind}_${group}${basis.id}`,
    condition,
    field: `${kind}${basis.per}`,
    threshold,
    applies_to: basis.applies_to,
    categories: categoriesInGroup(group),
  }));
}

const GROUPS = Object.entries(WHO_FOOD_GROUPS) as Array<
  [WhoFoodGroupId, WhoFoodGroup]
>;

const SUGAR_RULES = SUGAR_CONDITIONS.flatMap(
  ({ condition, drinksOnly, label, advice }) => {
    const food = drinksOnly ? "this drink" : "this kind of food";
    const fromGroups = GROUPS.filter(
      ([, group]) => !drinksOnly || group.drink
    ).flatMap(([id, group]) => [
      ...(group.totalSugar === undefined
        ? []
        : groupRules(condition, "sugar", id, group.totalSugar, {
            label,
            message: `Over WHO's sugar limit for ${food}: ${advice}`,
          })),
      ...(group.noAddedSugar && group.drink
        ? groupRules(condition, "added_sugar", id, 0, {
            label: "Added sugar",
            message: `WHO says ${food} shouldn't have added sugar: ${advice}`,
          })
        : []),
    ]);
    // Products WHO's groups don't fit, and foods WHO wants with no added
    // sugar: ICMR's high added-sugar level for any packaged food as sold
    // (Table 15.1: 3 g/100 g, 2 g/100 ml).
    const unplaced = [
      "unknown",
      ...UNGROUPED_CATEGORIES,
      ...NO_ADDED_SUGAR_FOOD_CATEGORIES,
    ];
    const fallback = drinksOnly
      ? []
      : [
          {
            ...SOLID,
            threshold: 3,
            categories: [...unplaced, ...DRINK_GROUP_CATEGORIES],
          },
          { ...LIQUID, threshold: 2, categories: unplaced },
        ].map((basis) => ({
          ...SEED,
          id: `${condition}_icmr_added_sugar_unknown${basis.id}`,
          condition,
          field: `added_sugar${basis.per}`,
          threshold: basis.threshold,
          applies_to: basis.applies_to,
          categories: basis.categories,
          label,
          message: `Over India's high added-sugar level (ICMR): ${advice}`,
        }));
    return [...fromGroups, ...fallback];
  }
);

const FAT_RULES = FAT_CONDITIONS.flatMap(
  ({ condition, label, advice, vanaspati }) => [
    ...GROUPS.flatMap(([id, group]) =>
      group.saturatedFat === undefined
        ? []
        : groupRules(condition, "saturated_fat", id, group.saturatedFat, {
            label,
            message: `Over WHO's saturated-fat limit for this kind of food: ${advice}`,
          })
    ),
    ...(vanaspati
      ? [
          {
            ...SEED,
            id: `${condition}_hydrogenated_fat`,
            condition,
            field: "ingredient_category",
            operator: "contains" as const,
            value: HYDROGENATED_FAT,
            // Also its topic in "What we checked": one for every condition.
            label: "Hydrogenated fat",
            message: `Made with hydrogenated fat (vanaspati), which ICMR says to avoid: ${advice}`,
          },
        ]
      : []),
  ]
);

/** A personalization rule as seeded: the rule plus its version window. */
export type PersonalizationSeed = PersonalizationRuleInput & {
  version: string;
  effective_from: Date;
  effective_to: Date | null;
};

export const CONDITION_RULE_SEEDS: PersonalizationSeed[] = [
  ...SUGAR_RULES,
  ...FAT_RULES,
];
