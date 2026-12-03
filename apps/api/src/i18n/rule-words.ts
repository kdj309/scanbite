import type { AppLanguage } from "@foodscanner/shared";
import type { RuleWords } from "./i18n.types";

/**
 * Rule labels and reasons live in Mongo, in English (rule sets and
 * personalization rules). Each translation is keyed by that English text, so
 * every variant of a rule (solid, drink, dessert) shares one entry, and a
 * rule whose text is new or edited simply stays English until translated.
 * AI-drafted; a native speaker reviews them before launch.
 */
const HI: RuleWords = {
  // Labels (chips)
  "Very high sugar": "बहुत ज़्यादा चीनी",
  "High sugar": "ज़्यादा चीनी",
  "High salt": "ज़्यादा नमक",
  "Palm oil": "पाम तेल",
  "Many additives": "बहुत सारे एडिटिव",
  "Ultra-processed": "बहुत ज़्यादा प्रोसेस्ड",
  "Too sweet for diabetes": "डायबिटीज़ के लिए बहुत मीठा",
  "Too salty for BP": "बीपी के लिए बहुत नमकीन",
  "Too salty for heart health": "दिल के लिए बहुत नमकीन",
  "Too salty for kidneys": "किडनी के लिए बहुत नमकीन",
  // Reasons
  "More than 22.5 g sugar per 100 g: very high":
    "प्रति 100 g में 22.5 g से ज़्यादा चीनी: बहुत ज़्यादा",
  "More than 5 g sugar per 100 g: too much to be called low sugar":
    "प्रति 100 g में 5 g से ज़्यादा चीनी: इसे कम चीनी नहीं कहा जा सकता",
  "More than 120 mg sodium per 100 g: too much to be called low salt":
    "प्रति 100 g में 120 mg से ज़्यादा सोडियम: इसे कम नमक नहीं कहा जा सकता",
  "More than 11.25 g sugar per 100 ml: very high for a drink":
    "प्रति 100 ml में 11.25 g से ज़्यादा चीनी: पेय के लिए बहुत ज़्यादा",
  "More than 2.5 g sugar per 100 ml: too much for a drink to be called low sugar":
    "प्रति 100 ml में 2.5 g से ज़्यादा चीनी: इस पेय को कम चीनी नहीं कहा जा सकता",
  "More than 120 mg sodium per 100 ml: too much for a drink to be called low salt":
    "प्रति 100 ml में 120 mg से ज़्यादा सोडियम: इस पेय को कम नमक नहीं कहा जा सकता",
  "Contains palm oil": "इसमें पाम तेल है",
  "4 or more additives": "4 या ज़्यादा एडिटिव",
  "Made with ingredients you wouldn't use cooking at home":
    "ऐसी सामग्री से बना जो घर के खाने में नहीं होती",
  "More than 12 g sugar per 100 g: over the WHO limit for frozen desserts":
    "प्रति 100 g में 12 g से ज़्यादा चीनी: फ्रोज़न डेज़र्ट के लिए WHO सीमा से ज़्यादा",
  "More than 100 mg sodium per 100 g: over the WHO limit for frozen desserts":
    "प्रति 100 g में 100 mg से ज़्यादा सोडियम: फ्रोज़न डेज़र्ट के लिए WHO सीमा से ज़्यादा",
  "More than 6 g sugar per 100 g: over the WHO limit for curded dairy desserts":
    "प्रति 100 g में 6 g से ज़्यादा चीनी: दही वाले डेज़र्ट के लिए WHO सीमा से ज़्यादा",
  "More than 100 mg sodium per 100 g: over the WHO limit for curded dairy desserts":
    "प्रति 100 g में 100 mg से ज़्यादा सोडियम: दही वाले डेज़र्ट के लिए WHO सीमा से ज़्यादा",
  "Sugar this high needs care with diabetes":
    "इतनी चीनी में डायबिटीज़ के साथ सावधानी ज़रूरी है",
  "Over India's high-salt level (ICMR): not advised with heart disease":
    "भारत के ज़्यादा नमक के स्तर (ICMR) से ऊपर: दिल की बीमारी में सलाह नहीं",
  "Over India's high-salt level (ICMR): not advised with high blood pressure":
    "भारत के ज़्यादा नमक के स्तर (ICMR) से ऊपर: हाई ब्लड प्रेशर में सलाह नहीं",
  "Over India's high-salt level (ICMR): not advised with kidney disease":
    "भारत के ज़्यादा नमक के स्तर (ICMR) से ऊपर: किडनी की बीमारी में सलाह नहीं",
};

const KN: RuleWords = {
  "Very high sugar": "ತುಂಬಾ ಹೆಚ್ಚು ಸಕ್ಕರೆ",
  "High sugar": "ಹೆಚ್ಚು ಸಕ್ಕರೆ",
  "High salt": "ಹೆಚ್ಚು ಉಪ್ಪು",
  "Palm oil": "ತಾಳೆ ಎಣ್ಣೆ",
  "Many additives": "ಹಲವು ಸೇರ್ಪಡೆಗಳು",
  "Ultra-processed": "ಅತಿ ಸಂಸ್ಕರಿತ",
  "Too sweet for diabetes": "ಮಧುಮೇಹಕ್ಕೆ ತುಂಬಾ ಸಿಹಿ",
  "Too salty for BP": "ಬಿಪಿಗೆ ತುಂಬಾ ಉಪ್ಪು",
  "Too salty for heart health": "ಹೃದಯಕ್ಕೆ ತುಂಬಾ ಉಪ್ಪು",
  "Too salty for kidneys": "ಕಿಡ್ನಿಗೆ ತುಂಬಾ ಉಪ್ಪು",
  "More than 22.5 g sugar per 100 g: very high":
    "100 g ಗೆ 22.5 g ಗಿಂತ ಹೆಚ್ಚು ಸಕ್ಕರೆ: ತುಂಬಾ ಹೆಚ್ಚು",
  "More than 5 g sugar per 100 g: too much to be called low sugar":
    "100 g ಗೆ 5 g ಗಿಂತ ಹೆಚ್ಚು ಸಕ್ಕರೆ: ಇದನ್ನು ಕಡಿಮೆ ಸಕ್ಕರೆ ಎನ್ನಲಾಗದು",
  "More than 120 mg sodium per 100 g: too much to be called low salt":
    "100 g ಗೆ 120 mg ಗಿಂತ ಹೆಚ್ಚು ಸೋಡಿಯಂ: ಇದನ್ನು ಕಡಿಮೆ ಉಪ್ಪು ಎನ್ನಲಾಗದು",
  "More than 11.25 g sugar per 100 ml: very high for a drink":
    "100 ml ಗೆ 11.25 g ಗಿಂತ ಹೆಚ್ಚು ಸಕ್ಕರೆ: ಪಾನೀಯಕ್ಕೆ ತುಂಬಾ ಹೆಚ್ಚು",
  "More than 2.5 g sugar per 100 ml: too much for a drink to be called low sugar":
    "100 ml ಗೆ 2.5 g ಗಿಂತ ಹೆಚ್ಚು ಸಕ್ಕರೆ: ಈ ಪಾನೀಯವನ್ನು ಕಡಿಮೆ ಸಕ್ಕರೆ ಎನ್ನಲಾಗದು",
  "More than 120 mg sodium per 100 ml: too much for a drink to be called low salt":
    "100 ml ಗೆ 120 mg ಗಿಂತ ಹೆಚ್ಚು ಸೋಡಿಯಂ: ಈ ಪಾನೀಯವನ್ನು ಕಡಿಮೆ ಉಪ್ಪು ಎನ್ನಲಾಗದು",
  "Contains palm oil": "ಇದರಲ್ಲಿ ತಾಳೆ ಎಣ್ಣೆ ಇದೆ",
  "4 or more additives": "4 ಅಥವಾ ಹೆಚ್ಚು ಸೇರ್ಪಡೆಗಳು",
  "Made with ingredients you wouldn't use cooking at home":
    "ಮನೆ ಅಡುಗೆಯಲ್ಲಿ ಬಳಸದ ಪದಾರ್ಥಗಳಿಂದ ಮಾಡಲಾಗಿದೆ",
  "More than 12 g sugar per 100 g: over the WHO limit for frozen desserts":
    "100 g ಗೆ 12 g ಗಿಂತ ಹೆಚ್ಚು ಸಕ್ಕರೆ: ಫ್ರೋಜನ್ ಡೆಸರ್ಟ್‌ಗಳ WHO ಮಿತಿಗಿಂತ ಹೆಚ್ಚು",
  "More than 100 mg sodium per 100 g: over the WHO limit for frozen desserts":
    "100 g ಗೆ 100 mg ಗಿಂತ ಹೆಚ್ಚು ಸೋಡಿಯಂ: ಫ್ರೋಜನ್ ಡೆಸರ್ಟ್‌ಗಳ WHO ಮಿತಿಗಿಂತ ಹೆಚ್ಚು",
  "More than 6 g sugar per 100 g: over the WHO limit for curded dairy desserts":
    "100 g ಗೆ 6 g ಗಿಂತ ಹೆಚ್ಚು ಸಕ್ಕರೆ: ಮೊಸರು ಆಧಾರಿತ ಡೆಸರ್ಟ್‌ಗಳ WHO ಮಿತಿಗಿಂತ ಹೆಚ್ಚು",
  "More than 100 mg sodium per 100 g: over the WHO limit for curded dairy desserts":
    "100 g ಗೆ 100 mg ಗಿಂತ ಹೆಚ್ಚು ಸೋಡಿಯಂ: ಮೊಸರು ಆಧಾರಿತ ಡೆಸರ್ಟ್‌ಗಳ WHO ಮಿತಿಗಿಂತ ಹೆಚ್ಚು",
  "Sugar this high needs care with diabetes":
    "ಇಷ್ಟು ಸಕ್ಕರೆ ಇದ್ದಾಗ ಮಧುಮೇಹದಲ್ಲಿ ಎಚ್ಚರಿಕೆ ಅಗತ್ಯ",
  "Over India's high-salt level (ICMR): not advised with heart disease":
    "ಭಾರತದ ಹೆಚ್ಚು-ಉಪ್ಪು ಮಟ್ಟಕ್ಕಿಂತ (ICMR) ಮೇಲೆ: ಹೃದ್ರೋಗದಲ್ಲಿ ಸೂಕ್ತವಲ್ಲ",
  "Over India's high-salt level (ICMR): not advised with high blood pressure":
    "ಭಾರತದ ಹೆಚ್ಚು-ಉಪ್ಪು ಮಟ್ಟಕ್ಕಿಂತ (ICMR) ಮೇಲೆ: ಅಧಿಕ ರಕ್ತದೊತ್ತಡದಲ್ಲಿ ಸೂಕ್ತವಲ್ಲ",
  "Over India's high-salt level (ICMR): not advised with kidney disease":
    "ಭಾರತದ ಹೆಚ್ಚು-ಉಪ್ಪು ಮಟ್ಟಕ್ಕಿಂತ (ICMR) ಮೇಲೆ: ಕಿಡ್ನಿ ಕಾಯಿಲೆಯಲ್ಲಿ ಸೂಕ್ತವಲ್ಲ",
};

export const RULE_WORDS: Record<Exclude<AppLanguage, "en">, RuleWords> = {
  hi: HI,
  kn: KN,
};

/** A rule's label or reason in `language`; English when not translated. */
export function ruleWords(english: string, language: AppLanguage): string {
  return language === "en"
    ? english
    : (RULE_WORDS[language][english] ?? english);
}
