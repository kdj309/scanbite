import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { phoneLanguage } from "./languages";
import { en } from "./locales/en";
import { hi } from "./locales/hi";
import { kn } from "./locales/kn";

// Starts in the phone's language; the saved choice (language-store) is
// applied before any screen renders. A hot reload in development runs this
// again: keep the language in use, or screens flip to the phone's language
// while the API still answers in the saved one.
const current = i18n.isInitialized ? i18n.language : undefined;
void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    hi: { translation: hi },
    kn: { translation: kn },
  },
  lng: current ?? phoneLanguage(),
  fallbackLng: "en",
  // React escapes already.
  interpolation: { escapeValue: false },
});

export { i18n };
