import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { phoneLanguage } from "./languages";
import { en } from "./locales/en";
import { hi } from "./locales/hi";
import { kn } from "./locales/kn";

// Starts in the phone's language; the saved choice (language-store) is
// applied before any screen renders.
void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    hi: { translation: hi },
    kn: { translation: kn },
  },
  lng: phoneLanguage(),
  fallbackLng: "en",
  // React escapes already.
  interpolation: { escapeValue: false },
});

export { i18n };
