import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  HLD_PERSONALIZATION_SEEDS,
  HLD_RULE_SET_SEED,
} from "../workers/seed/hld-seed";
import { RULE_EXPLAINER_ENTRIES } from "./rule-explainer-entries";
import { EXPLAINER_TRANSLATIONS } from "./rule-explainer-translations";

describe("rule explainers", () => {
  it("explains every seeded rule", () => {
    const explained = new Set(
      RULE_EXPLAINER_ENTRIES.flatMap((entry) => entry.rule_ids)
    );
    const missing = [...HLD_RULE_SET_SEED.rules, ...HLD_PERSONALIZATION_SEEDS]
      .map((rule) => rule.id)
      .filter((id) => !explained.has(id));
    assert.deepEqual(missing, []);
  });

  it("has Hindi and Kannada for every explainer", () => {
    for (const entry of RULE_EXPLAINER_ENTRIES) {
      const words = EXPLAINER_TRANSLATIONS[entry.rule_ids[0]];
      assert.ok(words?.hi && words?.kn, entry.title);
      for (const variant of entry.condition_variants) {
        assert.ok(words.hi.addenda?.[variant.condition], entry.title);
        assert.ok(words.kn.addenda?.[variant.condition], entry.title);
      }
    }
  });
});
