/** One search-a-licious hit, with the fields the importer asks for. */
export type OffPhotoHit = {
  code: string;
  product_name?: string;
  brands?: string | string[];
  quantity?: string;
  image_front_url?: string;
  image_ingredients_url?: string;
  image_nutrition_url?: string;
};

export type ImportOutcome = "live" | "needs_review" | "known" | "failed";

/** What happened to each barcode, kept so a restart carries on. */
export type ImportState = Record<
  string,
  { outcome: ImportOutcome; at: string; note?: string }
>;

export type ImportOptions = {
  /** Stops starting new reads once the label reads have cost this much. */
  maxUsd: number;
  /** Most products to read this run. */
  limit: number;
  concurrency: number;
  /** Photos and the state file; outside the repo, so they're kept. */
  dir: string;
};

/** A reader call's token use, for the spend cap. */
export type ReaderCall = { tier: "gemini" | "claude"; in: number; out: number };
