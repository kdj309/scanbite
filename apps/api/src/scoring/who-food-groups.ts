import {
  SHELF_NAMES,
  canonicalCategory,
  categoriesOn,
} from "../product-versions/shelves";

/**
 * WHO South-East Asia Nutrient Profile Model (25 Nov 2026, replaces the
 * 2017 model), Table 5: per 100 g (drinks: per 100 ml as labelled), a food
 * over any limit for its group "does not pass". Only the columns our rules
 * read: saturated fat, total sugar, and "added sugar 0" (any added sugar
 * fails). A dash in the table is left out here. Read from the PDF
 * 2026-12-07; agreed with Kartik as the per-shelf source for the condition
 * sugar and saturated-fat rules.
 */
export type WhoFoodGroup = {
  /** Words for a sentence: "over WHO's limit for <name>". */
  name: string;
  saturatedFat?: number;
  totalSugar?: number;
  /** The table's "0" added sugar: any added sugar fails. */
  noAddedSugar?: true;
  /** A drink group (6.x): the fatty-liver sugar rules read only these. */
  drink?: true;
};

export const WHO_FOOD_GROUPS = {
  confectionery: {
    name: "sweets and chocolate",
    saturatedFat: 3,
    totalSugar: 6,
  },
  fine_bakery: { name: "biscuits and cakes", saturatedFat: 3, totalSugar: 6 },
  bread: { name: "bread", saturatedFat: 3, totalSugar: 7 },
  cereals: { name: "cereals", saturatedFat: 5, totalSugar: 10 },
  savoury_snacks: {
    name: "salty snacks",
    saturatedFat: 3,
    noAddedSugar: true,
  },
  nuts: { name: "nuts", noAddedSugar: true },
  juice: { name: "juice", totalSugar: 6, noAddedSugar: true, drink: true },
  milk_drinks: {
    name: "milk drinks",
    saturatedFat: 4.5,
    noAddedSugar: true,
    drink: true,
  },
  flavoured_drinks: { name: "flavoured drinks", totalSugar: 3, drink: true },
  tea_coffee: { name: "tea and coffee", totalSugar: 3, drink: true },
  plant_drinks: { name: "plant-based drinks", totalSugar: 4, drink: true },
  frozen_desserts: { name: "frozen desserts", saturatedFat: 3, totalSugar: 20 },
  curded_desserts: {
    name: "curded dairy desserts",
    saturatedFat: 3,
    totalSugar: 6,
  },
  // Cheese has no saturated-fat limit (WHO keeps it out on purpose).
  cheese: { name: "cheese", noAddedSugar: true },
  ready_meals: { name: "ready meals", saturatedFat: 6, totalSugar: 12.5 },
  oils_fats: { name: "oils and fats", saturatedFat: 33 },
  processed_meat: { name: "processed meat and fish", saturatedFat: 2 },
  processed_fruit_veg: {
    name: "processed fruit and vegetables",
    noAddedSugar: true,
  },
  sauces: { name: "sauces", saturatedFat: 3, totalSugar: 6 },
  // A mixed dairy shelf (milk, paneer, curd, eggs): only what every kind on
  // it shares, so paneer isn't held to the milk-drink fat limit.
  dairy_mixed: { name: "dairy", noAddedSugar: true },
} satisfies Record<string, WhoFoodGroup>;

export type WhoFoodGroupId = keyof typeof WHO_FOOD_GROUPS;

/**
 * Each stored category (lower case, as the `category` fact carries it) and
 * its WHO group. A label read filed under a shelf name gets the group most
 * of that shelf is in, with the gentler limits where the shelf mixes groups
 * (noodles and bread sit with cereals). Categories WHO doesn't cover (dals,
 * eggs, baby food, alcohol) have no group, so no WHO rule.
 */
const GROUP_BY_CATEGORY: Record<string, WhoFoodGroupId> = {
  "sweets & chocolate": "confectionery",
  sweets: "confectionery",
  "chocolate products": "confectionery",
  "dark chocolates with hazelnuts": "confectionery",
  "confectionary based spreads": "confectionery",
  "biscuits & cakes": "fine_bakery",
  "biscuits and cakes": "fine_bakery",
  snacks: "fine_bakery",
  pastries: "fine_bakery",
  bread: "bread",
  "cereals, noodles & bread": "cereals",
  "breakfast cereals": "cereals",
  cereals: "cereals",
  breakfast: "cereals",
  "millet mix": "cereals",
  "salty snacks": "savoury_snacks",
  appetizers: "savoury_snacks",
  potatoes: "savoury_snacks",
  chips: "savoury_snacks",
  "ready to eat snacks": "savoury_snacks",
  "dals, nuts & dry fruit": "nuts",
  nuts: "nuts",
  "dried fruits": "processed_fruit_veg",
  "fruit juices": "juice",
  // Drink groups' limits are for the drink as drunk (WHO assesses a powder
  // as the drink it makes, which we can't), so only liquids are held to
  // them; powders and set curd get the fallback (condition-rules.ts).
  "health drinks": "milk_drinks",
  "barley malt flours": "milk_drinks",
  "milk and yogurt": "milk_drinks",
  "sugary & soft drinks": "flavoured_drinks",
  "sweetened beverages": "flavoured_drinks",
  "artificially sweetened beverages": "flavoured_drinks",
  "beverages and beverages preparations": "flavoured_drinks",
  "water & unsweetened drinks": "flavoured_drinks",
  "waters and flavored waters": "flavoured_drinks",
  "unsweetened beverages": "flavoured_drinks",
  "tea & coffee": "tea_coffee",
  "teas and herbal teas and coffees": "tea_coffee",
  "plant-based milk substitutes": "plant_drinks",
  "ice cream": "frozen_desserts",
  "dairy desserts": "curded_desserts",
  cheese: "cheese",
  "dairy & eggs": "dairy_mixed",
  "meals, meat & other": "ready_meals",
  "one-dish meals": "ready_meals",
  soups: "ready_meals",
  "pizza pies and quiches": "ready_meals",
  "meals with pork": "ready_meals",
  meat: "processed_meat",
  "processed meat": "processed_meat",
  "fish and seafood": "processed_meat",
  fruits: "processed_fruit_veg",
  vegetables: "processed_fruit_veg",
  pickle: "processed_fruit_veg",
  "oils & ghee": "oils_fats",
  fats: "oils_fats",
  "sauces & pickles": "sauces",
  "dressings and sauces": "sauces",
  "salty and fatty products": "sauces",
};

/** Every stored category in a group, as rules' `categories` lists them. */
export function categoriesInGroup(group: WhoFoodGroupId): string[] {
  return Object.entries(GROUP_BY_CATEGORY)
    .filter(([, id]) => id === group)
    .map(([category]) => category);
}

/**
 * Categories on a shelf that WHO doesn't cover (dals, eggs, baby food), in
 * the `category` fact's spelling: with "unknown", they get the fallback.
 */
export const UNGROUPED_CATEGORIES: string[] = SHELF_NAMES.flatMap(categoriesOn)
  .map((category) => category.toLowerCase())
  .filter((category) => !(category in GROUP_BY_CATEGORY));

/** The group a stored category is in; null when WHO doesn't cover it. */
export function whoFoodGroupOf(category: string): WhoFoodGroupId | null {
  return GROUP_BY_CATEGORY[category.trim().toLowerCase()] ?? null;
}

/**
 * The `category` fact: the catalogue's category in lower case, or
 * "unknown" when it's on no shelf (rules scoped to "unknown" are the
 * fallback for products we can't place).
 */
export function categoryFact(category: string): string {
  return canonicalCategory(category)?.toLowerCase() ?? "unknown";
}
