import { useStoredLanguage } from "./language-store";
import type { LanguageGateProps } from "./i18n.types";

/** Nothing renders until the saved language is applied: no flash of another. */
export function LanguageGate({ children }: LanguageGateProps) {
  const language = useStoredLanguage();
  return language.isPending ? null : children;
}
