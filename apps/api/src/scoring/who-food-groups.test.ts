import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { HealthConditionCode } from "@foodscanner/shared";
import { applyPersonalization } from "../personalization/apply-personalization";
import { translator } from "../i18n/i18n";
import { HLD_PERSONALIZATION_SEEDS } from "../workers/seed/hld-seed";
import { evaluateRules, ruleApplies } from "./evaluate-rules";
import { factsFromVersion, HYDROGENATED_FAT } from "./facts";
import { HLD_EXAMPLE_RULES } from "./hld-example-rules";
import { categoryFact, whoFoodGroupOf } from "./who-food-groups";
import { SHELF_NAMES, categoriesOn } from "../product-versions/shelves";

type Label = Parameters<typeof factsFromVersion>[0];

const label = (fields: Partial<Label>): Label => ({
  category: "Biscuits & cakes",
  ingredients: [],
  nutrition: {},
  nova_group: undefined,
  additive_count: undefined,
  ...fields,
});

const ingredients = (...raw: string[]) =>
  raw.map((text) => ({ raw: text })) as unknown as Label["ingredients"];

const flagsFor = (
  fields: Partial<Label>,
  conditions: HealthConditionCode[]
) => {
  const facts = factsFromVersion(label(fields), []);
  return applyPersonalization({
    base: evaluateRules(facts, HLD_EXAMPLE_RULES),
    facts,
    memberConditions: conditions,
    rules: HLD_PERSONALIZATION_SEEDS,
    t: translator("en"),
  });
};

describe("WHO food groups", () => {
  it("places every category on a shelf, or says WHO doesn't cover it", () => {
    const uncovered = SHELF_NAMES.flatMap(categoriesOn).filter(
      (category) => whoFoodGroupOf(category) === null
    );
    assert.deepEqual(uncovered.sort(), [
      "Alcoholic beverages",
      "Baby foods",
      "Baby milks",
      "Desserts & ice cream",
      "Eggs",
      "Legumes",
      "Tea, coffee & health drinks",
    ]);
  });

  it("carries the category in lower case, or unknown off every shelf", () => {
    assert.equal(categoryFact("Biscuits and cakes"), "biscuits and cakes");
    assert.equal(categoryFact("Protein powder"), "unknown");
  });

  it("applies a rule only to its kinds of food", () => {
    const rule = { categories: ["biscuits and cakes"] };
    assert.equal(ruleApplies(rule, { category: "biscuits and cakes" }), true);
    assert.equal(ruleApplies(rule, { category: "salty snacks" }), false);
    assert.equal(ruleApplies({}, { category: "salty snacks" }), true);
  });

  it("holds biscuits to 6 g sugar for diabetes, cereals to 10 g", () => {
    const at = (category: string, sugar: number) =>
      flagsFor({ category, nutrition: { sugar_per_100g: sugar } }, [
        "diabetic",
      ]).flags.map((flag) => flag.rule_id);
    assert.deepEqual(at("Biscuits & cakes", 8), [
      "diabetic_who_sugar_fine_bakery",
    ]);
    assert.deepEqual(at("Breakfast cereals", 8), []);
  });

  it("falls back to ICMR's added-sugar level for products on no shelf", () => {
    const overlay = flagsFor(
      { category: "unknown", nutrition: { added_sugar_per_100g: 4 } },
      ["diabetic"]
    );
    assert.deepEqual(
      overlay.flags.map((flag) => flag.rule_id),
      ["diabetic_icmr_added_sugar_unknown"]
    );
  });

  it("holds saturated fat to WHO's limit, never paneer's dairy shelf", () => {
    const fat = (category: string) =>
      flagsFor({ category, nutrition: { saturated_fat_per_100g: 10 } }, [
        "dyslipidemia",
      ]).flags.map((flag) => flag.rule_id);
    assert.deepEqual(fat("Salty snacks"), [
      "dyslipidemia_who_saturated_fat_savoury_snacks",
    ]);
    assert.deepEqual(fat("Cheese"), []);
    assert.deepEqual(fat("Dairy & eggs"), []);
    // Set curd isn't a milk drink.
    assert.deepEqual(fat("Milk and yogurt"), []);
  });

  it("reads a total sugar stored as text", () => {
    assert.deepEqual(
      flagsFor(
        {
          category: "unknown",
          nutrition: { sugar_per_100g: "1.5" } as unknown as Label["nutrition"],
        },
        ["diabetic"]
      ).unchecked,
      []
    );
  });

  it("settles a missing added-sugar value from total sugar", () => {
    const nuts = (sugar: number) =>
      flagsFor({ category: "Nuts", nutrition: { sugar_per_100g: sugar } }, [
        "diabetic",
      ]);
    // No sugar at all: no added sugar either.
    assert.deepEqual(nuts(0).unchecked, []);
    assert.equal(nuts(0).severity, "green");
    // Under ICMR's 3 g even if all of it were added.
    assert.deepEqual(nuts(2).unchecked, []);
    // Over it, added sugar not given: can't tell.
    assert.equal(nuts(5).unchecked.length, 1);
  });

  it("holds salty snacks to ICMR's 3 g, not WHO's zero", () => {
    const snack = (added: number) =>
      flagsFor(
        {
          category: "Salty snacks",
          nutrition: { sugar_per_100g: added, added_sugar_per_100g: added },
        },
        ["diabetic"]
      ).flags.map((flag) => flag.rule_id);
    assert.deepEqual(snack(2), []);
    assert.deepEqual(snack(4), ["diabetic_icmr_added_sugar_unknown"]);
  });

  it("keeps WHO's zero added sugar for juice", () => {
    assert.deepEqual(
      flagsFor(
        {
          category: "Fruit juices",
          nutrition: { sugar_per_100ml: 1, added_sugar_per_100ml: 1 },
        },
        ["diabetic"]
      ).flags.map((flag) => flag.rule_id),
      ["diabetic_who_added_sugar_juice_liquid"]
    );
  });

  it("holds drink powders to ICMR's level as sold, not a drink's", () => {
    const malt = flagsFor(
      {
        category: "Health drinks",
        nutrition: {
          sugar_per_100g: 30,
          added_sugar_per_100g: 2,
          saturated_fat_per_100g: 5,
        },
      },
      ["diabetic", "dyslipidemia", "fatty_liver"]
    );
    assert.deepEqual(malt.flags, []);
    assert.deepEqual(
      flagsFor(
        { category: "Health drinks", nutrition: { added_sugar_per_100g: 20 } },
        ["diabetic"]
      ).flags.map((flag) => flag.rule_id),
      ["diabetic_icmr_added_sugar_unknown"]
    );
  });

  it("checks sugar on shelves WHO doesn't cover, like dals", () => {
    assert.deepEqual(
      flagsFor(
        { category: "Legumes", nutrition: { added_sugar_per_100g: 9 } },
        ["diabetic"]
      ).flags.map((flag) => flag.rule_id),
      ["diabetic_icmr_added_sugar_unknown"]
    );
  });
});

describe("vanaspati", () => {
  it("is read from the label text, not 'non-hydrogenated'", () => {
    const tags = (...raw: string[]) =>
      factsFromVersion(label({ ingredients: ingredients(...raw) }), [])
        .ingredient_category;
    assert.deepEqual(tags("Wheat flour", "Vanaspati"), [HYDROGENATED_FAT]);
    assert.deepEqual(tags("Hydrogenated Vegetable Oil"), [HYDROGENATED_FAT]);
    assert.deepEqual(tags("Non-hydrogenated vegetable oil"), []);
    assert.deepEqual(tags("Fully hydrogenated palm oil"), []);
    assert.deepEqual(tags("Fully-hydrogenated palm oil"), []);
    // Spaced or en-dash spellings from labels and OCR.
    assert.deepEqual(tags("Vegetable fat (non – hydrogenated)"), []);
    assert.deepEqual(tags("Non  hydrogenated fat"), []);
    // Each mention on its own.
    assert.deepEqual(
      tags("Fats (non-hydrogenated palm oil, partially hydrogenated soy oil)"),
      [HYDROGENATED_FAT]
    );
  });

  it("raises it for high cholesterol", () => {
    const overlay = flagsFor({ ingredients: ingredients("Vanaspati") }, [
      "dyslipidemia",
    ]);
    assert.ok(
      overlay.flags.some(
        (flag) => flag.rule_id === "dyslipidemia_hydrogenated_fat"
      )
    );
  });

  it("can't be ruled out without an ingredient list", () => {
    const overlay = flagsFor({}, ["dyslipidemia"]);
    assert.ok(
      overlay.unchecked.some((gap) =>
        gap.text.includes("hydrogenated fat for high cholesterol")
      )
    );
  });
});
