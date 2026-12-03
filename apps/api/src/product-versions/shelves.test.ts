import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { categoriesOn, isSplitShelf, shelfOf, swapCategories } from "./shelves";

describe("shelves", () => {
  it("puts unevenly filed catalogue categories on one shelf", () => {
    // Malt drinks arrive under several Open Food Facts categories.
    assert.equal(shelfOf("Barley malt flours"), "Tea, coffee & health drinks");
    assert.equal(shelfOf("Chips"), "Salty snacks");
    assert.equal(shelfOf("Potatoes"), "Salty snacks");
  });

  it("keeps oils and ghee off the sauces shelf", () => {
    // Ketchup was offered ghee and sunflower oil as better options.
    assert.equal(shelfOf("Dressings and sauces"), "Sauces & pickles");
    assert.equal(shelfOf("Salty and fatty products"), "Sauces & pickles");
    assert.equal(shelfOf("Fats"), "Oils & ghee");
  });

  it("reads a shelf name however a label read capitalises it", () => {
    assert.equal(shelfOf("salty Snacks "), "Salty snacks");
  });

  it("has no shelf for a category it doesn't know", () => {
    assert.equal(shelfOf("unknown"), null);
    assert.equal(shelfOf("BISCUITS"), null);
  });

  it("finds a shelf's products under its own name and every category on it", () => {
    assert.deepEqual(categoriesOn("Biscuits & cakes"), [
      "Biscuits & cakes",
      "Biscuits and cakes",
      "Snacks",
      "Pastries",
    ]);
  });

  it("swaps malt drinks only with malt drinks, and tea with tea", () => {
    // Boost was offered teas as better options (2026-12-03).
    assert.deepEqual(swapCategories("Barley malt flours"), [
      "Health drinks",
      "Barley malt flours",
    ]);
    assert.deepEqual(swapCategories("tea & coffee"), [
      "Tea & coffee",
      "Teas and herbal teas and coffees",
    ]);
    assert.equal(shelfOf("Health drinks"), "Tea, coffee & health drinks");
  });

  it("keeps each dessert kind to itself", () => {
    assert.deepEqual(swapCategories("Ice cream"), ["Ice cream"]);
    assert.deepEqual(swapCategories("Dairy desserts"), ["Dairy desserts"]);
  });

  it("swaps across the whole shelf when it isn't split", () => {
    assert.deepEqual(swapCategories("Chips"), categoriesOn("Salty snacks"));
    assert.equal(swapCategories("unknown"), null);
  });

  it("knows which shelf names stand for kinds", () => {
    assert.equal(isSplitShelf("Tea, coffee & health drinks"), true);
    assert.equal(isSplitShelf("desserts & ice cream "), true);
    assert.equal(isSplitShelf("Salty snacks"), false);
    assert.equal(isSplitShelf("Ice cream"), false);
  });
});
