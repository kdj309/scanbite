import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  HEALTH_CONDITION_CODES,
  HEALTH_CONDITION_LABELS,
  HEALTH_CONDITION_SHORT_LABELS,
  createHouseholdMemberRequestSchema,
  healthConditionCodeSchema,
  healthConditionListSchema,
} from "@foodscanner/shared";

describe("health condition codes", () => {
  it("accepts the seven canonical codes and rejects synonyms", () => {
    assert.equal(HEALTH_CONDITION_CODES.length, 7);
    assert.equal(healthConditionCodeSchema.parse("diabetic"), "diabetic");
    assert.equal(healthConditionCodeSchema.parse("obesity"), "obesity");
    assert.equal(
      healthConditionCodeSchema.parse("cardiovascular"),
      "cardiovascular"
    );
    assert.equal(
      healthConditionCodeSchema.safeParse("diabetes").success,
      false
    );
    assert.equal(
      healthConditionCodeSchema.safeParse("Diabetic").success,
      false
    );
    assert.equal(
      healthConditionCodeSchema.safeParse("heart disease").success,
      false
    );
    // No label source for these, so they aren't offered (2026-12-07).
    for (const removed of ["gout", "pcos", "hypothyroidism"]) {
      assert.equal(healthConditionCodeSchema.safeParse(removed).success, false);
    }
  });

  it("exposes a full name and an everyday name for every code", () => {
    assert.equal(HEALTH_CONDITION_LABELS.cardiovascular, "Heart disease");
    assert.equal(HEALTH_CONDITION_LABELS.obesity, "Obesity");
    assert.deepEqual(HEALTH_CONDITION_SHORT_LABELS, {
      diabetic: "Sugar",
      hypertensive: "BP",
      obesity: "Weight",
      cardiovascular: "Heart",
      dyslipidemia: "Cholesterol",
      chronic_kidney_disease: "Kidney",
      fatty_liver: "Fatty liver",
    });
    for (const code of HEALTH_CONDITION_CODES) {
      assert.ok(HEALTH_CONDITION_LABELS[code].length > 0);
      assert.ok(HEALTH_CONDITION_SHORT_LABELS[code].length > 0);
    }
  });

  it("rejects unknown or duplicate conditions on household create", () => {
    const base = { name: "Ada", relationship: "self" as const };
    assert.equal(
      createHouseholdMemberRequestSchema.safeParse({
        ...base,
        conditions: ["diabetic", "obesity"],
      }).success,
      true
    );
    assert.equal(
      createHouseholdMemberRequestSchema.safeParse({
        ...base,
        conditions: ["diabetes"],
      }).success,
      false
    );
    assert.equal(
      healthConditionListSchema.safeParse(["diabetic", "diabetic"]).success,
      false
    );
  });
});
