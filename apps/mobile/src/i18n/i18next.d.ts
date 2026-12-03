import "i18next";
import type { en } from "./locales/en";

// Typed keys: t("welcome.title") is checked against the English file.
declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "translation";
    resources: { translation: typeof en };
  }
}
