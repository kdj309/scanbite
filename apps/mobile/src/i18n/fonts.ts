import type { AppLanguage } from "@foodscanner/shared";
import { fonts } from "@/theme";

type Weight = keyof typeof fonts;

/**
 * Manrope has no Devanagari or Kannada letters, so those languages use
 * Noto Sans in the same weights (it has Latin too, for product names).
 */
const SCRIPT_FONTS: Record<AppLanguage, Record<Weight, string>> = {
  en: fonts,
  hi: {
    medium: "NotoSansDevanagari_500Medium",
    semibold: "NotoSansDevanagari_600SemiBold",
    bold: "NotoSansDevanagari_700Bold",
    extrabold: "NotoSansDevanagari_800ExtraBold",
  },
  kn: {
    medium: "NotoSansKannada_500Medium",
    semibold: "NotoSansKannada_600SemiBold",
    bold: "NotoSansKannada_700Bold",
    extrabold: "NotoSansKannada_800ExtraBold",
  },
};

const WEIGHT_OF = new Map<string, Weight>(
  Object.entries(fonts).map(([weight, family]) => [family, weight as Weight])
);

/** The family to draw a Manrope style in for this language. */
export function scriptFont(family: string, language: string): string {
  const weight = WEIGHT_OF.get(family);
  const set = SCRIPT_FONTS[language as AppLanguage];
  return weight && set ? set[weight] : family;
}

/** These scripts sit taller than Latin: give lines room so marks aren't cut. */
export function scriptLineHeight(lineHeight: number, language: string): number {
  return language === "hi" || language === "kn"
    ? Math.round(lineHeight * 1.25)
    : lineHeight;
}
