import type { AppLanguage } from "@foodscanner/shared";
import { useTranslation } from "react-i18next";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/components";
import { LANGUAGES } from "@/i18n/languages";
import { useSetLanguage } from "@/i18n/language-store";
import {
  colors,
  radii,
  screenGutter,
  sheetBottomPadding,
  spacing,
} from "@/theme";
import { LanguageTile } from "./language-tile";
import type { LanguageSheetProps } from "./language.types";

/** Change the language later (design L-C): applies at once, then closes. */
export function LanguageSheet({ visible, onClose }: LanguageSheetProps) {
  const { t, i18n } = useTranslation();
  const setLanguage = useSetLanguage();
  const insets = useSafeAreaInsets();

  const pick = async (code: AppLanguage) => {
    await setLanguage(code);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable
        style={styles.backdrop}
        accessibilityLabel={t("common.close")}
        onPress={onClose}
      />
      <View
        style={[
          styles.sheet,
          { paddingBottom: sheetBottomPadding(insets.bottom) },
        ]}
      >
        <View style={styles.grab} />
        <Text variant="h1" accessibilityRole="header">
          {t("language.choose")}
        </Text>
        <View accessibilityRole="radiogroup" style={styles.tiles}>
          {LANGUAGES.map((option) => (
            <LanguageTile
              key={option.code}
              option={option}
              compact
              selected={option.code === i18n.language}
              onPress={() => void pick(option.code)}
            />
          ))}
        </View>
        <Text variant="caption" style={styles.centered}>
          {t("language.asPrinted")}
        </Text>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(26,21,35,0.45)" },
  sheet: {
    gap: spacing.sm,
    paddingHorizontal: screenGutter,
    paddingTop: spacing.sm,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    backgroundColor: colors.background,
  },
  grab: {
    alignSelf: "center",
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.hairline,
    marginBottom: spacing.xxs,
  },
  tiles: { gap: spacing.sm },
  centered: { textAlign: "center" },
});
