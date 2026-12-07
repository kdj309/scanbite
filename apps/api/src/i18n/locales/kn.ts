import type { Translations } from "../i18n.types";

/** AI-drafted; a native speaker reviews it before launch. */
export const kn: Translations = {
  and: "ಮತ್ತು",
  flagged: "ಗಮನಿಸಬೇಕಾದದ್ದು",
  notChecked: "{{topic}} ಪರಿಶೀಲಿಸಿಲ್ಲ",
  couldntCheck: "{{fact}} ಪರಿಶೀಲಿಸಲಾಗಲಿಲ್ಲ",
  couldntCheckFor: "{{conditions}} ಗಾಗಿ {{fact}} ಪರಿಶೀಲಿಸಲಾಗಲಿಲ್ಲ",
  allergy: "ಅಲರ್ಜಿ",
  facts: {
    sugar: { topic: "ಸಕ್ಕರೆ", inText: "ಸಕ್ಕರೆ" },
    salt: { topic: "ಉಪ್ಪು", inText: "ಉಪ್ಪು" },
    saturatedFat: {
      topic: "ಸ್ಯಾಚುರೇಟೆಡ್ ಕೊಬ್ಬು",
      inText: "ಸ್ಯಾಚುರೇಟೆಡ್ ಕೊಬ್ಬು",
    },
    addedSugar: { topic: "ಸೇರಿಸಿದ ಸಕ್ಕರೆ", inText: "ಸೇರಿಸಿದ ಸಕ್ಕರೆ" },
    additives: { topic: "ಸೇರ್ಪಡೆಗಳು", inText: "ಸೇರ್ಪಡೆಗಳು" },
    processing: { topic: "ಸಂಸ್ಕರಣೆ", inText: "ಇದು ಎಷ್ಟು ಸಂಸ್ಕರಿತ" },
  },
  conditions: {
    diabetic: "ಮಧುಮೇಹ",
    hypertensive: "ಅಧಿಕ ರಕ್ತದೊತ್ತಡ",
    obesity: "ಸ್ಥೂಲಕಾಯ",
    cardiovascular: "ಹೃದ್ರೋಗ",
    dyslipidemia: "ಅಧಿಕ ಕೊಲೆಸ್ಟ್ರಾಲ್",
    chronic_kidney_disease: "ದೀರ್ಘಕಾಲದ ಕಿಡ್ನಿ ಕಾಯಿಲೆ",
    fatty_liver: "ಫ್ಯಾಟಿ ಲಿವರ್",
  },
  allergens: {
    peanuts: "ಕಡಲೆಕಾಯಿ",
    tree_nuts: "ಬೀಜಗಳು (ಬಾದಾಮಿ, ಗೋಡಂಬಿ)",
    milk: "ಹಾಲು",
    gluten: "ಗ್ಲುಟೆನ್",
    egg: "ಮೊಟ್ಟೆ",
    fish: "ಮೀನು",
    shellfish: "ಚಿಪ್ಪುಮೀನು (ಸೀಗಡಿ, ಏಡಿ)",
    soy: "ಸೋಯಾ",
    sesame: "ಎಳ್ಳು",
    mustard: "ಸಾಸಿವೆ",
    sulphites: "ಸಲ್ಫೈಟ್",
  },
  allergen: {
    contains: "ಇದರಲ್ಲಿ {{name}} ಇದೆ",
    containsIn: 'ಇದರಲ್ಲಿ {{name}} ಇದೆ — ಪದಾರ್ಥಗಳಲ್ಲಿ: "{{ingredient}}"',
    containsDeclared: "ಇದರಲ್ಲಿ {{name}} ಇದೆ — ಪ್ಯಾಕ್ ಮೇಲೆ ಬರೆದಿದೆ",
    mayContain: "ಇದರಲ್ಲಿ {{name}} ಇರಬಹುದು",
    mayContainText:
      "ಇದರಲ್ಲಿ {{name}} ಅಂಶ ಇರಬಹುದು — {{name}} ಅಲರ್ಜಿ ಇರುವವರಿಗೆ ಸುರಕ್ಷಿತವಲ್ಲ",
    noIngredients: "{{name}} ಪರಿಶೀಲಿಸಲಾಗಲಿಲ್ಲ — ಪದಾರ್ಥಗಳ ಪಟ್ಟಿ ಇಲ್ಲ",
  },
  better: {
    less: "{{percent}}% ಕಡಿಮೆ {{fact}}",
    freeOf: "{{thing}} ಇಲ್ಲ",
    lessProcessed: "ಕಡಿಮೆ ಸಂಸ್ಕರಿತ",
    fewerAdditives: "ಕಡಿಮೆ ಸೇರ್ಪಡೆಗಳು",
  },
  severity: { red: "ತಪ್ಪಿಸಿ", yellow: "ಎಚ್ಚರಿಕೆ", green: "ಸುರಕ್ಷಿತ" },
  push: {
    failedTitle: "ಆ ಫೋಟೋಗಳನ್ನು ಓದಲಾಗಲಿಲ್ಲ",
    failedBody:
      "ಲೇಬಲ್ ಅನ್ನು ಸಮತಟ್ಟಾಗಿ, ಚೆನ್ನಾಗಿ ಬೆಳಕಿನಲ್ಲಿ ಇಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    reviewTitle: "ಉತ್ಪನ್ನ ಸೇರಿಸಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದ",
    reviewBody:
      "ನಾವು ಲೇಬಲ್ ಅನ್ನು ಸೂಕ್ಷ್ಮವಾಗಿ ನೋಡುತ್ತಿದ್ದೇವೆ, ನಿಮಗೆ ತಿಳಿಸುತ್ತೇವೆ.",
    ready: "{{name}} ಸಿದ್ಧವಾಗಿದೆ",
    unread: "ಲೇಬಲ್ ಓದಲಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಲು ಟ್ಯಾಪ್ ಮಾಡಿ.",
    tapToSee: "ಇದರಲ್ಲಿ ಏನಿದೆ ಎಂದು ನೋಡಲು ಟ್ಯಾಪ್ ಮಾಡಿ.",
    safeFor: "{{names}}: ಸುರಕ್ಷಿತ",
    verdictFor: "{{name}}: {{severity}}",
    more: "+{{count}} ಇನ್ನಷ್ಟು",
    namesMore: "{{names}} ಮತ್ತು ಇನ್ನೂ {{count}}",
    amp: " ಮತ್ತು ",
  },
  household: {
    consentFirst:
      "ಆರೋಗ್ಯ ಮಾಹಿತಿ ಸೇರಿಸುವ ಮೊದಲು, ನಾವು ಅದನ್ನು ಹೇಗೆ ಬಳಸುತ್ತೇವೆ ಎಂಬುದಕ್ಕೆ ಒಪ್ಪಿಗೆ ನೀಡಿ.",
  },
};
