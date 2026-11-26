import type { AppLanguage } from "@foodscanner/shared";
import type { ReactNode } from "react";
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

/**
 * Android sizes a snug label to its estimated width, and Hindi and Kannada
 * lines lay out a hair wider than that, so the last word wrapped out of
 * sight ("बेहतर विकल्प देखें" showed "बेहतर विकल्प"). A trailing space counts
 * in the estimate but hangs off the line: just enough room. Plain text only;
 * nested Text is left as it is.
 */
export function withScriptRoom(
  children: ReactNode,
  language: string
): ReactNode {
  if (language !== "hi" && language !== "kn") {
    return children;
  }
  if (typeof children === "string") {
    return `${children} `;
  }
  if (
    Array.isArray(children) &&
    children.every(
      (child) => typeof child === "string" || typeof child === "number"
    )
  ) {
    return [...children, " "];
  }
  return children;
}
