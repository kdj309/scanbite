import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Model } from "mongoose";
import type { AliasService } from "../alias/alias.service";
import type { ProductDocument } from "../database/schemas/product.schema";
import type { ProductVersionDocument } from "../database/schemas/product-version.schema";
import type { ScoringService } from "../scoring/scoring.service";
import { ProductVersionIngestionService } from "./product-version-ingestion.service";

function service(): ProductVersionIngestionService {
  const alias = {
    resolveRaw: async (raw: string) => ({
      canonical_id: null,
      status: "unresolved" as const,
      raw,
    }),
  } as unknown as AliasService;
  return new ProductVersionIngestionService(
    {} as Model<ProductDocument>,
    {} as Model<ProductVersionDocument>,
    alias,
    {} as ScoringService
  );
}

describe("ProductVersionIngestionService.resolveIngredients", () => {
  it("drops blank entries a label read can return", async () => {
    const rows = await service().resolveIngredients([
      "Sugar",
      "",
      "  ",
      "Wheat flour",
    ]);
    assert.deepEqual(
      rows.map((row) => row.raw),
      ["Sugar", "Wheat flour"]
    );
  });
});
