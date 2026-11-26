import type { Serving } from "@foodscanner/shared";

const SERVING_UNITS: Record<string, Serving["unit"]> = {
  g: "g",
  gm: "g",
  gms: "g",
  gram: "g",
  grams: "g",
  ml: "ml",
};

/**
 * "40 g", "1 bar (40 g)", "Per serve (40g)", "200 ml", "12,5 g" -> its grams
 * or millilitres. With several weights ("2 x 20 g (40 g)") the one in
 * brackets is the whole serving. Unknown when there's no weight or volume
 * ("1 bar"), both ("30 g (makes 200 ml)"), or several unbracketed amounts.
 */
export function parseServing(text: unknown): Serving | undefined {
  if (typeof text !== "string") {
    return undefined;
  }
  const found: Array<Serving & { bracketed: boolean }> = [];
  const pattern = /(\d+(?:[.,]\d+)?)\s*([a-z]+)/g;
  const lower = text.toLowerCase();
  for (const match of lower.matchAll(pattern)) {
    const unit = SERVING_UNITS[match[2]];
    const amount = Number(match[1].replace(",", "."));
    if (unit && amount > 0) {
      const before = lower.slice(0, match.index);
      const bracketed = before.lastIndexOf("(") > before.lastIndexOf(")");
      found.push({ amount, unit, bracketed });
    }
  }
  if (new Set(found.map((serving) => serving.unit)).size !== 1) {
    return undefined;
  }
  const amounts = new Set(found.map((serving) => serving.amount));
  const pick =
    amounts.size === 1 ? found[0] : found.filter((s) => s.bracketed).at(-1);
  return pick && { amount: pick.amount, unit: pick.unit };
}
