import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkOperator, type RuleInput } from "../../scoring/evaluate-rules";
import { HLD_PERSONALIZATION_SEEDS, HLD_RULE_SET_SEED } from "./hld-seed";

describe("HLD seed documents", () => {
  it("gives every numeric rule a number to compare", () => {
    const rules: Pick<RuleInput, "id" | "operator" | "threshold" | "value">[] =
      [...HLD_RULE_SET_SEED.rules, ...HLD_PERSONALIZATION_SEEDS];
    for (const rule of rules) {
      assert.doesNotThrow(
        () => checkOperator(rule.operator, 0, rule.threshold, rule.value),
        rule.id
      );
    }
  });

  it("seeds the HLD §6b illustration rules plus the citable FSSAI claim-gate rules", () => {
    const byId = Object.fromEntries(
      HLD_RULE_SET_SEED.rules.map((rule) => [rule.id, rule])
    );
    assert.equal(HLD_RULE_SET_SEED.version, "4");
    assert.equal(byId.sugar_uk_fop?.operator, ">");
    assert.equal(byId.sugar_uk_fop?.threshold, 22.5);
    assert.equal(byId.sugar_uk_fop?.severity, "red");
    // Plain words with the number; the source is cited in the explainer.
    assert.match(byId.sugar_uk_fop?.reason ?? "", /22\.5 g sugar per 100 g/);
    assert.doesNotMatch(byId.sugar_uk_fop?.reason ?? "", /Exceeds WHO/);
    assert.equal(byId.fssai_cannot_claim_low_sugar?.operator, ">");
    assert.equal(byId.fssai_cannot_claim_low_sugar?.threshold, 5);
    assert.equal(byId.fssai_cannot_claim_low_sugar?.severity, "yellow");
    assert.equal(byId.fssai_cannot_claim_low_sodium?.operator, ">");
    assert.equal(byId.fssai_cannot_claim_low_sodium?.threshold, 120);
    assert.equal(byId.fssai_cannot_claim_low_sodium?.severity, "yellow");
    assert.equal(byId.sugar_uk_fop?.applies_to, "solid");
    assert.equal(byId.fssai_cannot_claim_low_sugar?.applies_to, "solid");
    assert.equal(byId.fssai_cannot_claim_low_sodium?.applies_to, "solid");
    assert.equal(byId.sugar_uk_fop_liquid?.field, "sugar_per_100ml");
    assert.equal(byId.sugar_uk_fop_liquid?.threshold, 11.25);
    assert.equal(byId.sugar_uk_fop_liquid?.severity, "red");
    assert.equal(byId.sugar_uk_fop_liquid?.applies_to, "liquid");
    assert.equal(
      byId.fssai_cannot_claim_low_sugar_liquid?.field,
      "sugar_per_100ml"
    );
    assert.equal(byId.fssai_cannot_claim_low_sugar_liquid?.threshold, 2.5);
    assert.equal(
      byId.fssai_cannot_claim_low_sugar_liquid?.applies_to,
      "liquid"
    );
    assert.equal(
      byId.fssai_cannot_claim_low_sodium_liquid?.field,
      "sodium_per_100ml"
    );
    assert.equal(byId.fssai_cannot_claim_low_sodium_liquid?.threshold, 120);
    assert.equal(
      byId.fssai_cannot_claim_low_sodium_liquid?.applies_to,
      "liquid"
    );
    assert.equal(byId.palm_oil?.operator, "contains");
    assert.equal(byId.palm_oil?.value, "palm_oil");
    assert.equal(byId.palm_oil?.severity, "yellow");
    assert.equal(byId.additives?.operator, ">=");
    assert.equal(byId.additives?.threshold, 4);
    assert.equal(byId.nova4?.operator, "==");
    assert.equal(byId.nova4?.value, 4);
    assert.equal(byId.nova4?.severity, "yellow");
  });

  it("holds sugar to WHO's 2026 limit for the kind of food", () => {
    const byId = Object.fromEntries(
      HLD_PERSONALIZATION_SEEDS.map((rule) => [rule.id, rule])
    );
    const biscuits = byId.diabetic_who_sugar_fine_bakery;
    assert.deepEqual(
      [biscuits?.field, biscuits?.threshold, biscuits?.applies_to],
      ["sugar_per_100g", 6, "solid"]
    );
    assert.ok(biscuits?.categories?.includes("biscuits and cakes"));
    assert.equal(byId.diabetic_who_sugar_frozen_desserts?.threshold, 20);
    assert.equal(
      byId.diabetic_who_sugar_frozen_desserts?.applies_to,
      "frozen_dessert"
    );
    // Products WHO's groups don't fit: ICMR's high added-sugar level.
    const fallback = byId.diabetic_icmr_added_sugar_unknown?.categories ?? [];
    for (const category of ["unknown", "legumes", "health drinks"]) {
      assert.ok(fallback.includes(category), category);
    }
    assert.equal(byId.diabetic_icmr_added_sugar_unknown_liquid?.threshold, 2);
    // The old 15 g line is gone.
    assert.equal(byId.diabetic_sugar_escalation, undefined);
    for (const rule of HLD_PERSONALIZATION_SEEDS) {
      assert.equal(rule.effect, "escalate one level");
    }
  });

  it("checks fatty liver's sugar on drinks only", () => {
    const liver = HLD_PERSONALIZATION_SEEDS.filter(
      (rule) => rule.condition === "fatty_liver" && rule.field.includes("sugar")
    );
    assert.ok(liver.length > 0);
    assert.ok(
      liver.every((rule) =>
        /juice|milk_drinks|flavoured_drinks|tea_coffee|plant_drinks/.test(
          rule.id
        )
      )
    );
  });

  it("flags vanaspati for cholesterol, heart and weight", () => {
    const vanaspati = HLD_PERSONALIZATION_SEEDS.filter(
      (rule) => rule.value === "hydrogenated_fat"
    );
    assert.deepEqual(
      vanaspati.map((rule) => rule.condition),
      ["dyslipidemia", "cardiovascular", "obesity"]
    );
  });

  it("seeds the ICMR high-salt level for BP, heart and kidney disease", () => {
    // The dessert forms reuse the solid level (scoring/dessert-groups.test).
    const salt = HLD_PERSONALIZATION_SEEDS.filter(
      (rule) =>
        rule.field.startsWith("sodium_") &&
        (rule.applies_to === "solid" || rule.applies_to === "liquid")
    );
    // ICMR–NIN DGI 2024 Table 15.1: 625 / 175 mg salt, salt is 40% sodium.
    assert.deepEqual(
      salt.map((rule) => [
        rule.id,
        rule.condition,
        rule.field,
        rule.operator,
        rule.threshold,
        rule.applies_to,
      ]),
      [
        [
          "hypertensive_sodium_escalation",
          "hypertensive",
          "sodium_per_100g",
          ">",
          250,
          "solid",
        ],
        [
          "hypertensive_sodium_escalation_liquid",
          "hypertensive",
          "sodium_per_100ml",
          ">",
          70,
          "liquid",
        ],
        [
          "cardiovascular_sodium_escalation",
          "cardiovascular",
          "sodium_per_100g",
          ">",
          250,
          "solid",
        ],
        [
          "cardiovascular_sodium_escalation_liquid",
          "cardiovascular",
          "sodium_per_100ml",
          ">",
          70,
          "liquid",
        ],
        [
          "chronic_kidney_disease_sodium_escalation",
          "chronic_kidney_disease",
          "sodium_per_100g",
          ">",
          250,
          "solid",
        ],
        [
          "chronic_kidney_disease_sodium_escalation_liquid",
          "chronic_kidney_disease",
          "sodium_per_100ml",
          ">",
          70,
          "liquid",
        ],
      ]
    );
  });

  it("never seeds two personal rules with the same id", () => {
    const ids = HLD_PERSONALIZATION_SEEDS.map((rule) => rule.id);
    assert.equal(new Set(ids).size, ids.length);
  });
});
