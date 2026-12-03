import type { LanguageOption } from "@/i18n/i18n.types";

export interface LanguageTileProps {
  option: LanguageOption;
  selected: boolean;
  onPress: () => void;
  /** Smaller, for the sheet (design L-C). */
  compact?: boolean;
}

export interface LanguageSheetProps {
  visible: boolean;
  onClose: () => void;
}
