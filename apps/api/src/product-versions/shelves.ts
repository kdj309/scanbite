/**
 * Shelves: the groups a shopper would compare products within ("Better
 * options" swaps stay on one shelf). The catalogue's categories come from
 * Open Food Facts, where volunteers file products unevenly (malt drinks
 * sit under three different ones), so each category is placed on a shelf
 * here. Products read from label photos are filed under a shelf name, or
 * on a split shelf under its kind (SHELF_KINDS: "Ice cream", "Health
 * drinks"). Agreed with Kartik 2026-11-08; oils split from sauces
 * 2026-11-17; tea and health drinks kept apart 2026-12-03.
 * Categories not listed have no shelf.
 */
export const SHELVES = {
  "Biscuits & cakes": ["Biscuits and cakes", "Snacks", "Pastries"],
  "Salty snacks": ["Appetizers", "Potatoes", "Chips", "Ready to Eat Snacks"],
  "Sweets & chocolate": [
    "Sweets",
    "Chocolate products",
    "Dark chocolates with hazelnuts",
    "Confectionary based spreads",
  ],
  "Desserts & ice cream": ["Ice cream", "Dairy desserts"],
  "Sugary & soft drinks": [
    "Sweetened beverages",
    "Artificially sweetened beverages",
    "Fruit juices",
    "Beverages And Beverages Preparations",
    "Alcoholic beverages",
  ],
  "Water & unsweetened drinks": [
    "Waters and flavored waters",
    "Unsweetened beverages",
  ],
  "Tea, coffee & health drinks": [
    "Tea & coffee",
    "Health drinks",
    "Teas and herbal teas and coffees",
    "Barley malt flours",
  ],
  "Cereals, noodles & bread": [
    "Breakfast cereals",
    "Cereals",
    "breakfast",
    "Millet Mix",
    "Bread",
  ],
  "Dairy & eggs": [
    "Milk and yogurt",
    "Cheese",
    "Plant-based milk substitutes",
    "Eggs",
  ],
  "Dals, nuts & dry fruit": ["Legumes", "Nuts", "Dried fruits"],
  // Apart from oils: ghee is never a swap for ketchup, whatever its numbers.
  "Sauces & pickles": [
    "Dressings and sauces",
    "Salty and fatty products",
    "Pickle",
  ],
  "Oils & ghee": ["Fats"],
  "Meals, meat & other": [
    "One-dish meals",
    "Soups",
    "Meat",
    "Processed meat",
    "Fish and seafood",
    "Meals with pork",
    "Pizza pies and quiches",
    "Fruits",
    "Vegetables",
    "Baby foods",
    "Baby milks",
  ],
} as const;

export type Shelf = keyof typeof SHELVES;

export const SHELF_NAMES = Object.keys(SHELVES) as Shelf[];

// Keyed lower case: a label read may write "Salty Snacks".
const SHELF_BY_CATEGORY = new Map<string, Shelf>(
  SHELF_NAMES.flatMap((shelf) =>
    categoriesOn(shelf).map(
      (category) => [category.toLowerCase(), shelf] as const
    )
  )
);

/** The shelf a stored category belongs on; null when it has none. */
export function shelfOf(category: string): Shelf | null {
  return SHELF_BY_CATEGORY.get(category.trim().toLowerCase()) ?? null;
}

// Lower case to the catalogue's own spelling.
const CANONICAL = new Map<string, string>(
  SHELF_NAMES.flatMap((shelf) =>
    categoriesOn(shelf).map(
      (category) => [category.toLowerCase(), category] as const
    )
  )
);

/**
 * A category as the catalogue spells it ("ice cream" → "Ice cream"), or a
 * shelf name; null when it's on no shelf.
 */
export function canonicalCategory(category: string): string | null {
  return CANONICAL.get(category.trim().toLowerCase()) ?? null;
}

/** Every stored category that sits on this shelf, the shelf name included. */
export function categoriesOn(shelf: Shelf): string[] {
  return [shelf, ...SHELVES[shelf]];
}

/**
 * Shelves that hold kinds never swapped for each other, each kind with the
 * stored categories in it. Desserts: their WHO limits differ (agreed
 * 2026-11-16). Malt drinks and tea: Boost was offered teas as better
 * options (agreed 2026-12-03). A label read is asked for the kind, not the
 * shelf name.
 */
export const SHELF_KINDS: Partial<Record<Shelf, Record<string, string[]>>> = {
  "Desserts & ice cream": {
    "Ice cream": ["Ice cream"],
    "Dairy desserts": ["Dairy desserts"],
  },
  "Tea, coffee & health drinks": {
    "Tea & coffee": ["Tea & coffee", "Teas and herbal teas and coffees"],
    "Health drinks": ["Health drinks", "Barley malt flours"],
  },
};

/** True for a split shelf's own name, which no product should be filed under. */
export function isSplitShelf(category: string): boolean {
  return SHELF_NAMES.some(
    (shelf) =>
      shelf.toLowerCase() === category.trim().toLowerCase() &&
      shelf in SHELF_KINDS
  );
}

/**
 * The stored categories a product can be swapped with: its kind on a split
 * shelf, else its whole shelf; null when it's on no shelf.
 */
export function swapCategories(category: string): string[] | null {
  const shelf = shelfOf(category);
  if (shelf === null) {
    return null;
  }
  const wanted = category.trim().toLowerCase();
  const kind = Object.values(SHELF_KINDS[shelf] ?? {}).find((categories) =>
    categories.some((c) => c.toLowerCase() === wanted)
  );
  return kind ?? categoriesOn(shelf);
}
