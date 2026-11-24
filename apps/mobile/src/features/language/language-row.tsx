import type { AppLanguage } from "@foodscanner/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { LinkRow } from "@/components";
import { languageOption } from "@/i18n/languages";
import { LanguageSheet } from "./language-sheet";

/** "Language · ಕನ್ನಡ ›" on Family and Your profile (design L-C). */
export function LanguageRow() {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <LinkRow
        icon="globe"
        // Always also in English, so anyone can find the way back.
        label={
          i18n.language === "en"
            ? t("language.row")
            : `${t("language.row")} · Language`
        }
        value={languageOption(i18n.language as AppLanguage).label}
        onPress={() => setOpen(true)}
      />
      <LanguageSheet visible={open} onClose={() => setOpen(false)} />
    </>
  );
}
