import type { AppLanguage } from "@foodscanner/shared";
import i18next, { type TFunction } from "i18next";
import { en } from "./locales/en";
import { hi } from "./locales/hi";
import { kn } from "./locales/kn";

/** The API's own instance: it answers each user in their language. */
const instance = i18next.createInstance();
void instance.init({
  resources: {
    en: { translation: en },
    hi: { translation: hi },
    kn: { translation: kn },
  },
  lng: "en",
  fallbackLng: "en",
  initAsync: false,
  // JSON responses and push text, never HTML.
  interpolation: { escapeValue: false },
});
// "Contains {{name, lowercase}}": English sentences lowercase names
// ("Contains peanuts"); Hindi and Kannada have no case.
instance.services.formatter?.add("lowercase", (value: string) =>
  value.toLowerCase()
);

/** Every string the API writes, in one language. */
export function translator(language: AppLanguage): TFunction {
  return instance.getFixedT(language);
}
