/**
 * Everything the API writes in words, in English. hi.ts and kn.ts must have
 * every key (Translations). Rule labels and reasons stored in Mongo are
 * translated by their English text instead: see rule-words.ts.
 */
export const en = {
  and: "and",
  flagged: "Flagged",
  notChecked: "{{topic}} not checked",
  couldntCheck: "Couldn't check {{fact}}",
  couldntCheckFor: "Couldn't check {{fact}} for {{conditions}}",
  allergy: "allergy",
  facts: {
    sugar: { topic: "Sugar", inText: "sugar" },
    salt: { topic: "Salt", inText: "salt" },
    saturatedFat: { topic: "Saturated fat", inText: "saturated fat" },
    addedSugar: { topic: "Added sugar", inText: "added sugar" },
    additives: { topic: "Additives", inText: "additives" },
    processing: { topic: "Processing", inText: "how processed it is" },
  },
  /** Inside sentences: "Couldn't check salt for heart disease". */
  conditions: {
    diabetic: "diabetes",
    hypertensive: "hypertension",
    obesity: "obesity",
    cardiovascular: "heart disease",
    dyslipidemia: "high cholesterol",
    chronic_kidney_disease: "chronic kidney disease",
    fatty_liver: "fatty liver",
  },
  allergens: {
    peanuts: "Peanuts",
    tree_nuts: "Tree nuts",
    milk: "Milk",
    gluten: "Gluten",
    egg: "Egg",
    fish: "Fish",
    shellfish: "Shellfish",
    soy: "Soy",
    sesame: "Sesame",
    mustard: "Mustard",
    sulphites: "Sulphites",
  },
  allergen: {
    contains: "Contains {{name, lowercase}}",
    containsIn:
      'Contains {{name, lowercase}} — in the ingredients: "{{ingredient}}"',
    containsDeclared: "Contains {{name, lowercase}} — declared on the pack",
    mayContain: "May contain {{name, lowercase}}",
    mayContainText:
      "May contain traces of {{name, lowercase}} — not safe with a {{name, lowercase}} allergy",
    noIngredients:
      "Couldn't check for {{name, lowercase}} — no ingredient list",
  },
  better: {
    less: "{{percent}}% less {{fact}}",
    freeOf: "No {{thing, lowercase}}",
    lessProcessed: "Less processed",
    fewerAdditives: "Fewer additives",
  },
  severity: { red: "Avoid", yellow: "Caution", green: "Safe" },
  push: {
    failedTitle: "We couldn't read those photos",
    failedBody: "Try again with the label flat and well lit.",
    reviewTitle: "Thanks for adding a product",
    reviewBody:
      "We're taking a closer look at the label and will let you know.",
    ready: "{{name}} is ready",
    unread: "Couldn't read the label. Tap to try again.",
    tapToSee: "Tap to see what's in it.",
    safeFor: "Safe for {{names}}",
    verdictFor: "{{severity}} for {{name}}",
    more: "+{{count}} more",
    namesMore: "{{names}} & {{count}} more",
    amp: " & ",
  },
  household: {
    consentFirst: "Agree to how we use health info before adding it.",
  },
};
