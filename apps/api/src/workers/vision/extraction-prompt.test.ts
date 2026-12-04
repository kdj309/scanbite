import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EXTRACTION_PROMPT } from "./extraction-prompt";

describe("EXTRACTION_PROMPT categories", () => {
  it("offers the dessert kinds, not the dessert shelf's name", () => {
    assert.match(EXTRACTION_PROMPT, /"Ice cream"/);
    assert.match(EXTRACTION_PROMPT, /"Dairy desserts"/);
    assert.doesNotMatch(EXTRACTION_PROMPT, /Desserts & ice cream/);
  });

  it("offers tea and health drinks apart, not their shelf's name", () => {
    assert.match(EXTRACTION_PROMPT, /"Tea & coffee"/);
    assert.match(EXTRACTION_PROMPT, /"Health drinks"/);
    assert.doesNotMatch(EXTRACTION_PROMPT, /"Tea, coffee & health drinks"/);
  });

  it("still offers the other shelves by name", () => {
    assert.match(EXTRACTION_PROMPT, /"Salty snacks"/);
  });
});
