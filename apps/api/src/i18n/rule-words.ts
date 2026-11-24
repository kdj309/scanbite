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
  "High total sugars (UK FoP 2016 band) — illustration, not WHO":
    "कुल चीनी ज़्यादा है (UK FoP 2016 सीमा)",
  'Exceeds FSSAI "low sugars" claim threshold (Claims 2018, 5 g/100 g)':
    'FSSAI की "कम चीनी" सीमा से ज़्यादा (5 g/100 g)',
  'Exceeds FSSAI "low sodium" claim threshold (Claims 2018, 120 mg/100 g)':
    'FSSAI की "कम सोडियम" सीमा से ज़्यादा (120 mg/100 g)',
  "High total sugars for a drink (UK FoP 2016 liquid band) — illustration, not WHO":
    "पेय के लिए कुल चीनी ज़्यादा है (UK FoP 2016 सीमा)",
  'Exceeds FSSAI "low sugars" claim threshold for drinks (Claims 2018, 2.5 g/100 ml)':
    'पेय के लिए FSSAI की "कम चीनी" सीमा से ज़्यादा (2.5 g/100 ml)',
  'Exceeds FSSAI "low sodium" claim threshold for drinks (Claims 2018, 120 mg/100 ml)':
    'पेय के लिए FSSAI की "कम सोडियम" सीमा से ज़्यादा (120 mg/100 ml)',
  "Contains palm oil": "इसमें पाम तेल है",
  "High additive count": "बहुत सारे एडिटिव",
  "Ultra-processed — ingredients/additives not typical of home cooking":
    "बहुत ज़्यादा प्रोसेस्ड — ऐसी सामग्री जो घर के खाने में नहीं होती",
  "Over the WHO South-East Asia limit for frozen desserts (12 g sugar per 100 g)":
    "फ्रोज़न डेज़र्ट के लिए WHO दक्षिण-पूर्व एशिया सीमा से ज़्यादा (12 g चीनी प्रति 100 g)",
  "Over the WHO South-East Asia limit for frozen desserts (100 mg sodium per 100 g)":
    "फ्रोज़न डेज़र्ट के लिए WHO दक्षिण-पूर्व एशिया सीमा से ज़्यादा (100 mg सोडियम प्रति 100 g)",
  "Over the WHO South-East Asia limit for curded dairy desserts (6 g sugar per 100 g)":
    "दही वाले डेज़र्ट के लिए WHO दक्षिण-पूर्व एशिया सीमा से ज़्यादा (6 g चीनी प्रति 100 g)",
  "Over the WHO South-East Asia limit for curded dairy desserts (100 mg sodium per 100 g)":
    "दही वाले डेज़र्ट के लिए WHO दक्षिण-पूर्व एशिया सीमा से ज़्यादा (100 mg सोडियम प्रति 100 g)",
  "High sugar — caution advised for diabetics":
    "ज़्यादा चीनी — डायबिटीज़ में सावधानी रखें",
  "Over ICMR's high-salt level — not advised for heart disease":
    "ICMR के ज़्यादा नमक के स्तर से ऊपर — दिल की बीमारी में सलाह नहीं",
  "Over ICMR's high-salt level — not advised for high blood pressure":
    "ICMR के ज़्यादा नमक के स्तर से ऊपर — हाई ब्लड प्रेशर में सलाह नहीं",
  "Over ICMR's high-salt level — not advised for kidney disease":
    "ICMR के ज़्यादा नमक के स्तर से ऊपर — किडनी की बीमारी में सलाह नहीं",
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
  "High total sugars (UK FoP 2016 band) — illustration, not WHO":
    "ಒಟ್ಟು ಸಕ್ಕರೆ ಹೆಚ್ಚು (UK FoP 2016 ಮಿತಿ)",
  'Exceeds FSSAI "low sugars" claim threshold (Claims 2018, 5 g/100 g)':
    'FSSAI "ಕಡಿಮೆ ಸಕ್ಕರೆ" ಮಿತಿಗಿಂತ ಹೆಚ್ಚು (5 g/100 g)',
  'Exceeds FSSAI "low sodium" claim threshold (Claims 2018, 120 mg/100 g)':
    'FSSAI "ಕಡಿಮೆ ಸೋಡಿಯಂ" ಮಿತಿಗಿಂತ ಹೆಚ್ಚು (120 mg/100 g)',
  "High total sugars for a drink (UK FoP 2016 liquid band) — illustration, not WHO":
    "ಪಾನೀಯಕ್ಕೆ ಒಟ್ಟು ಸಕ್ಕರೆ ಹೆಚ್ಚು (UK FoP 2016 ಮಿತಿ)",
  'Exceeds FSSAI "low sugars" claim threshold for drinks (Claims 2018, 2.5 g/100 ml)':
    'ಪಾನೀಯಗಳಿಗೆ FSSAI "ಕಡಿಮೆ ಸಕ್ಕರೆ" ಮಿತಿಗಿಂತ ಹೆಚ್ಚು (2.5 g/100 ml)',
  'Exceeds FSSAI "low sodium" claim threshold for drinks (Claims 2018, 120 mg/100 ml)':
    'ಪಾನೀಯಗಳಿಗೆ FSSAI "ಕಡಿಮೆ ಸೋಡಿಯಂ" ಮಿತಿಗಿಂತ ಹೆಚ್ಚು (120 mg/100 ml)',
  "Contains palm oil": "ಇದರಲ್ಲಿ ತಾಳೆ ಎಣ್ಣೆ ಇದೆ",
  "High additive count": "ಹಲವು ಸೇರ್ಪಡೆಗಳು",
  "Ultra-processed — ingredients/additives not typical of home cooking":
    "ಅತಿ ಸಂಸ್ಕರಿತ — ಮನೆ ಅಡುಗೆಯಲ್ಲಿ ಬಳಸದ ಪದಾರ್ಥಗಳು",
  "Over the WHO South-East Asia limit for frozen desserts (12 g sugar per 100 g)":
    "ಫ್ರೋಜನ್ ಡೆಸರ್ಟ್‌ಗಳಿಗೆ WHO ಆಗ್ನೇಯ ಏಷ್ಯಾ ಮಿತಿಗಿಂತ ಹೆಚ್ಚು (100 g ಗೆ 12 g ಸಕ್ಕರೆ)",
  "Over the WHO South-East Asia limit for frozen desserts (100 mg sodium per 100 g)":
    "ಫ್ರೋಜನ್ ಡೆಸರ್ಟ್‌ಗಳಿಗೆ WHO ಆಗ್ನೇಯ ಏಷ್ಯಾ ಮಿತಿಗಿಂತ ಹೆಚ್ಚು (100 g ಗೆ 100 mg ಸೋಡಿಯಂ)",
  "Over the WHO South-East Asia limit for curded dairy desserts (6 g sugar per 100 g)":
    "ಮೊಸರು ಆಧಾರಿತ ಡೆಸರ್ಟ್‌ಗಳಿಗೆ WHO ಆಗ್ನೇಯ ಏಷ್ಯಾ ಮಿತಿಗಿಂತ ಹೆಚ್ಚು (100 g ಗೆ 6 g ಸಕ್ಕರೆ)",
  "Over the WHO South-East Asia limit for curded dairy desserts (100 mg sodium per 100 g)":
    "ಮೊಸರು ಆಧಾರಿತ ಡೆಸರ್ಟ್‌ಗಳಿಗೆ WHO ಆಗ್ನೇಯ ಏಷ್ಯಾ ಮಿತಿಗಿಂತ ಹೆಚ್ಚು (100 g ಗೆ 100 mg ಸೋಡಿಯಂ)",
  "High sugar — caution advised for diabetics":
    "ಹೆಚ್ಚು ಸಕ್ಕರೆ — ಮಧುಮೇಹಿಗಳು ಎಚ್ಚರಿಕೆ ವಹಿಸಿ",
  "Over ICMR's high-salt level — not advised for heart disease":
    "ICMR ಹೆಚ್ಚು-ಉಪ್ಪು ಮಟ್ಟಕ್ಕಿಂತ ಮೇಲೆ — ಹೃದ್ರೋಗಕ್ಕೆ ಸೂಕ್ತವಲ್ಲ",
  "Over ICMR's high-salt level — not advised for high blood pressure":
    "ICMR ಹೆಚ್ಚು-ಉಪ್ಪು ಮಟ್ಟಕ್ಕಿಂತ ಮೇಲೆ — ಅಧಿಕ ರಕ್ತದೊತ್ತಡಕ್ಕೆ ಸೂಕ್ತವಲ್ಲ",
  "Over ICMR's high-salt level — not advised for kidney disease":
    "ICMR ಹೆಚ್ಚು-ಉಪ್ಪು ಮಟ್ಟಕ್ಕಿಂತ ಮೇಲೆ — ಕಿಡ್ನಿ ಕಾಯಿಲೆಗೆ ಸೂಕ್ತವಲ್ಲ",
};

const RULE_WORDS: Record<Exclude<AppLanguage, "en">, RuleWords> = {
  hi: HI,
  kn: KN,
};

/** A rule's label or reason in `language`; English when not translated. */
export function ruleWords(english: string, language: AppLanguage): string {
  return language === "en"
    ? english
    : (RULE_WORDS[language][english] ?? english);
}
