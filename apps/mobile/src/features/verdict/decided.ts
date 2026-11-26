import type { TFunction } from "i18next";
import {
  LABEL_NUTRIENTS,
  NUTRIENT_KEYS,
  type HouseholdMember,
  type NutrientKey,
  type Nutrition,
  type ProductFoundResponse,
  type ProductSummary,
  type Serving,
  type Verdict,
} from "@foodscanner/shared";
import { ALL } from "./view";
import type {
  DecidedFor,
  DecidedParams,
  FlaggedNutrients,
  FlagTone,
  NutrientLabel,
  NutritionRow,
  Tile,
  TileSpec,
} from "./decided.types";

/** How we decided (design 12a): where the product's facts came from. */
export function sourceLine(
  source: ProductSummary["source"],
  t: TFunction
): string {
  switch (source) {
    case "ai_photos":
      return t("decided.fromAi");
    case "label_check":
      return t("decided.fromLabel");
    default:
      return t("decided.fromOff");
  }
}

/**
 * Names for the label's nutrients. Order and units come from the shared
 * LABEL_NUTRIENTS, the same list the API reads labels with.
 */
const NUTRIENT_LABELS: Record<NutrientKey, NutrientLabel> = {
  energy_kcal: {},
  protein: {},
  carbohydrate: {},
  sugar: { sub: true },
  added_sugar: { sub: true },
  total_fat: {},
  saturated_fat: { sub: true },
  trans_fat: { sub: true },
  cholesterol: {},
  sodium: {},
};

/** The four numbers shown as tiles. */
const TILES: readonly TileSpec[] = [
  { key: "sugar", unitShown: true },
  { key: "sodium", unitShown: true },
  { key: "total_fat", unitShown: true },
  { key: "energy_kcal", unitShown: false },
];

/** "100 g" or "100 ml", whichever the label used. */
export function basis(nutrition: Nutrition): string {
  const keys = Object.keys(nutrition);
  const perGram = keys.some((key) => key.endsWith("_per_100g"));
  const perMl = keys.some((key) => key.endsWith("_per_100ml"));
  return perMl && !perGram ? "100 ml" : "100 g";
}

/**
 * The label's serving, when values per 100 of the same unit can be shown
 * per serving too (design 12b): grams for per 100 g, ml for per 100 ml.
 */
export function servingFor(
  nutrition: Nutrition,
  serving: Serving | null | undefined
): Serving | undefined {
  const numbers = Object.values(nutrition).some((v) => typeof v === "number");
  return serving && numbers && basis(nutrition) === `100 ${serving.unit}`
    ? serving
    : undefined;
}

/** "40 g". */
export function servingText(serving: Serving): string {
  return `${serving.amount} ${serving.unit}`;
}

/**
 * A per-100 value in one serving: 28.25 g per 100 g -> 11.3 g in 40 g. Only
 * a value on the serving's own basis: per 100 ml can't scale by grams.
 */
function inServing(
  nutrition: Nutrition,
  key: NutrientKey,
  serving: Serving | undefined
): number | undefined {
  const value = serving && nutrition[`${key}_per_100${serving.unit}`];
  if (!serving || typeof value !== "number") return undefined;
  const amount = (value * serving.amount) / 100;
  return amount >= 100 ? Math.round(amount) : Math.round(amount * 10) / 10;
}

/** The label's value for a nutrient, or undefined when it didn't give one. */
function readValue(
  nutrition: Nutrition,
  key: string
): number | string | undefined {
  return (
    nutrition[`${key}_per_100g`] ?? nutrition[`${key}_per_100ml`] ?? undefined
  );
}

function format(value: number | string, unit: string): string {
  return typeof value === "number" ? `${value} ${unit}` : value;
}

/**
 * The nutrients a flag read ("sodium_per_100g" → sodium), each in the tone
 * of its flag. Reasons come worst first, so the first flag on a nutrient
 * sets its tone.
 */
export function flaggedNutrients(verdict: Verdict): FlaggedNutrients {
  const flagged = new Map<string, FlagTone>();
  for (const reason of verdict.reasons) {
    if (reason.kind !== "flag" || !reason.field || reason.severity === "green")
      continue;
    const key = reason.field.replace(/_per_100(g|ml)$/, "");
    if (!flagged.has(key)) flagged.set(key, reason.severity);
  }
  return flagged;
}

/**
 * Where the verdict's (i) leads (design 12a): a catalogue product by
 * barcode or a label check by its id, for whoever is picked. With "All"
 * picked, no member is sent and the screen explains the most affected
 * person. Undefined when there's nothing to look the product up by.
 */
export function decidedParams(
  result: ProductFoundResponse,
  barcode: string | undefined,
  selected: string
): DecidedParams | undefined {
  // Left out, not undefined: the router would send "undefined" as text.
  const forWhom = selected === ALL ? {} : { member: selected };
  if (barcode) return { barcode, ...forWhom };
  if (result.product.source === "label_check") {
    return { check: result.product.product_version_id, ...forWhom };
  }
  return undefined;
}

const NOTHING_FLAGGED: FlaggedNutrients = new Map();

/**
 * Who the screen explains: the person picked on the verdict, else (for
 * "All") the one it's worst for, else the first person.
 */
export function decidedFor(
  result: ProductFoundResponse,
  members: readonly HouseholdMember[],
  memberId: string | undefined
): DecidedFor {
  const shown =
    result.members.find((m) => m.member_id === memberId) ??
    result.members.find((m) => m.member_id === result.overall.member_id) ??
    result.members[0];
  return {
    person: members.find((m) => m.id === shown?.member_id),
    verdict: shown?.verdict,
    flagged: shown ? flaggedNutrients(shown.verdict) : NOTHING_FLAGGED,
  };
}

/** Every nutrient the label gave, in label order. */
export function nutritionRows(
  nutrition: Nutrition,
  flagged: FlaggedNutrients,
  t: TFunction,
  serving?: Serving
): NutritionRow[] {
  const rows: NutritionRow[] = [];
  for (const key of NUTRIENT_KEYS) {
    const value = readValue(nutrition, key);
    if (value === undefined) continue;
    const { sub } = NUTRIENT_LABELS[key];
    const perServing = inServing(nutrition, key, serving);
    rows.push({
      name: t(`nutrients.${key}`),
      value: format(value, LABEL_NUTRIENTS[key]),
      ...(perServing !== undefined && {
        perServing: format(perServing, LABEL_NUTRIENTS[key]),
      }),
      sub: sub === true,
      tone: flagged.get(key),
    });
  }
  return rows;
}

/** The four key numbers; one the label didn't give shows a dash. */
export function tiles(
  nutrition: Nutrition,
  flagged: FlaggedNutrients,
  t: TFunction,
  serving?: Serving
): Tile[] {
  return TILES.map(({ key, unitShown }) => {
    const unit = unitShown ? LABEL_NUTRIENTS[key] : "";
    const perServing = inServing(nutrition, key, serving);
    return {
      name: t(`nutrients.${key}`),
      value: tileValue(readValue(nutrition, key), unit),
      ...(perServing !== undefined && {
        perServing: t("decided.perServingTile", {
          value: tileValue(perServing, unit),
        }),
      }),
      tone: flagged.get(key),
    };
  });
}

/** "3 g", or the number alone with no unit, or a dash when it's missing. */
function tileValue(value: number | string | undefined, unit: string): string {
  if (value === undefined) return "–";
  if (!unit) return String(value);
  return format(value, unit);
}
