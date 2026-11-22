import type { AppLanguage } from "@foodscanner/shared";
import type { ReactNode } from "react";
import type { en } from "./locales/en";

/** One choice on the language screen and sheet (designs L-B, L-C). */
export interface LanguageOption {
  code: AppLanguage;
  /** In its own script: "हिन्दी". */
  label: string;
  /** A letter of the script for the tile: "अ". */
  glyph: string;
  /** In English, for screen readers and logs. */
  english: string;
}

/** Same keys as English, each a string: every language must have them all. */
type Strings<T> = {
  [K in keyof T]: T[K] extends string ? string : Strings<T[K]>;
};
export type Translations = Strings<typeof en>;

export interface LanguageGateProps {
  children: ReactNode;
}
