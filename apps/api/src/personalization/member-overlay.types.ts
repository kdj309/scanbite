/** Which words name a nutrition fact (locale facts.*), and its unit. */
export type NutritionFact = {
  words:
    | "sugar"
    | "salt"
    | "saturatedFat"
    | "addedSugar"
    | "additives"
    | "processing";
  unit?: "g" | "mg";
};
