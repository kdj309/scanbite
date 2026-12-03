import type { en } from "./locales/en";

/** Same keys as English, each a string: every language must have them all. */
type Strings<T> = {
  [K in keyof T]: T[K] extends string ? string : Strings<T[K]>;
};
export type Translations = Strings<typeof en>;

/** Hindi and Kannada for each rule label and reason, by its English text. */
export type RuleWords = Record<string, string>;
