import { appLanguageSchema, type AppLanguage } from "@foodscanner/shared";
import { getLocales } from "expo-localization";
import type { LanguageOption } from "./i18n.types";

export const LANGUAGES: readonly LanguageOption[] = [
  { code: "en", label: "English", glyph: "Aa", english: "English" },
  { code: "hi", label: "हिन्दी", glyph: "अ", english: "Hindi" },
  { code: "kn", label: "ಕನ್ನಡ", glyph: "ಅ", english: "Kannada" },
];

/** The phone's language if we have it, else English. */
export function phoneLanguage(): AppLanguage {
  for (const locale of getLocales()) {
    const parsed = appLanguageSchema.safeParse(locale.languageCode);
    if (parsed.success) {
      return parsed.data;
    }
  }
  return "en";
}

export function languageOption(code: AppLanguage): LanguageOption {
  return LANGUAGES.find((option) => option.code === code) ?? LANGUAGES[0];
}
