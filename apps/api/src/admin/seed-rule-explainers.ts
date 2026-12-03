import "reflect-metadata";
/**
 * Seeds the rule_explainers collection (HLD §16, educational content
 * feature) — human-reviewed content for the example rules and the
 * condition salt rules and the WHO dessert limits, grouped into 7 topics since several rule_ids are
 * the same educational
 * concept at different solid/liquid thresholds, not separate things to
 * explain. AI-drafted, human-reviewed and edited before going in here —
 * see the product-strategy conversation this came out of, not auto-
 * published from a model's first pass.
 *
 * Idempotent — upserts by each entry's first rule_id, safe to re-run after
 * content edits.
 *
 *   pnpm exec tsc -p tsconfig.json && node dist/admin/seed-rule-explainers.js
 */
import mongoose from "mongoose";
import {
  RuleExplainer,
  RuleExplainerSchema,
} from "../database/schemas/rule-explainer.schema";
import { RULE_EXPLAINER_ENTRIES } from "./rule-explainer-entries";
import { EXPLAINER_TRANSLATIONS } from "./rule-explainer-translations";

const MONGO_URI =
  process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27018/foodscanner";

async function main() {
  await mongoose.connect(MONGO_URI);
  const explainers = mongoose.model(RuleExplainer.name, RuleExplainerSchema);

  let upserted = 0;
  for (const entry of RULE_EXPLAINER_ENTRIES) {
    await explainers
      .updateOne(
        { rule_ids: entry.rule_ids[0] },
        {
          $set: {
            ...entry,
            translations: EXPLAINER_TRANSLATIONS[entry.rule_ids[0]] ?? {},
          },
        },
        { upsert: true }
      )
      .exec();
    console.log(
      `upserted explainer "${entry.title}" (${entry.rule_ids.join(", ")})`
    );
    upserted += 1;
  }

  console.log(`\nDone. Upserted ${upserted} explainers.`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
