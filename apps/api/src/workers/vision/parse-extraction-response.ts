import { Logger } from "@nestjs/common";
import {
  extractionOutputSchema,
  unlistedNutritionKeys,
  type ExtractionOutput,
} from "./extraction-output";

const logger = new Logger("ExtractionResponse");

/** Models sometimes wrap JSON in a markdown fence despite being told not to — same tolerance as the eval harness. */
export function parseExtractionResponse(text: string): ExtractionOutput {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = (fenced ? fenced[1] : text).trim();
  const json: unknown = JSON.parse(raw);
  const unlisted = unlistedNutritionKeys(
    (json as { nutrition?: unknown } | null)?.nutrition
  );
  if (unlisted.length > 0) {
    logger.warn(
      `Dropped nutrition keys the rules don't read: ${unlisted.join(", ")}`
    );
  }
  const output = extractionOutputSchema.parse(json);
  const lost = droppedPerServing(
    (json as { nutrition?: unknown } | null)?.nutrition,
    output.nutrition
  );
  if (lost.length > 0) {
    logger.warn(`Per-serving values not converted: ${lost.join(", ")}`);
  }
  return output;
}

/** Per-serving keys with no per-100 value for that nutrient in the result. */
function droppedPerServing(
  incoming: unknown,
  kept: Record<string, unknown>
): string[] {
  if (typeof incoming !== "object" || incoming === null) {
    return [];
  }
  return Object.keys(incoming).filter((key) => {
    if (!key.endsWith("_per_serving")) {
      return false;
    }
    const nutrient = key.replace(/_per_serving$/, "");
    return (
      typeof kept[`${nutrient}_per_100g`] !== "number" &&
      typeof kept[`${nutrient}_per_100ml`] !== "number"
    );
  });
}
