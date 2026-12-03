import type { AppLanguage } from "@foodscanner/shared";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Bitey, Button, Text } from "@/components";
import { i18n } from "@/i18n/i18n";
import { LANGUAGES } from "@/i18n/languages";
import { useSetLanguage } from "@/i18n/language-store";
import { colors, screenGutter, spacing } from "@/theme";
import { LanguageTile } from "./language-tile";

/** The prompt in all three, each in its own script, whatever the phone's language. */
const ALL_LANGUAGES_PROMPT: readonly (readonly [AppLanguage, string])[] = [
  ["en", "Choose your language"],
  ["hi", "अपनी भाषा चुनें"],
  ["kn", "ನಿಮ್ಮ ಭಾಷೆ ಆಯ್ಕೆಮಾಡಿ"],
];

/**
 * "Choose your language" (design L-B): the first screen on a new phone,
 * before the welcome. The phone's language starts selected; tapping
 * another shows the screen in it at once.
 */
export function LanguageScreen() {
  const { t } = useTranslation();
  const setLanguage = useSetLanguage();
  const [selected, setSelected] = useState(i18n.language as AppLanguage);
  const [saving, setSaving] = useState(false);

  const pick = (code: AppLanguage) => {
    setSelected(code);
    void i18n.changeLanguage(code);
  };

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.head}>
          <View style={styles.disc}>
            <Bitey size={86} />
          </View>
          <Text variant="h1" accessibilityRole="header" style={styles.centered}>
            {t("language.choose")}
          </Text>
          <View style={styles.prompts}>
            {ALL_LANGUAGES_PROMPT.map(([code, text]) => (
              <Text key={code} variant="caption" language={code}>
                {text}
              </Text>
            ))}
          </View>
        </View>
        <View accessibilityRole="radiogroup" style={styles.tiles}>
          {LANGUAGES.map((option) => (
            <LanguageTile
              key={option.code}
              option={option}
              selected={option.code === selected}
              onPress={() => pick(option.code)}
            />
          ))}
        </View>
        <Text variant="caption" style={styles.centered}>
          {t("language.fromPhone")}
        </Text>
      </ScrollView>
      <Button
        title={t("language.continue")}
        loading={saving}
        onPress={async () => {
          setSaving(true);
          // Already showing in it; if saving fails, it's asked again later.
          await setLanguage(selected).catch(() => undefined);
          router.replace("/onboarding");
        }}
        style={styles.continue}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: {
    gap: 18,
    paddingHorizontal: 22,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.md,
  },
  head: { alignItems: "center", gap: 14 },
  prompts: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    columnGap: spacing.sm,
  },
  disc: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.brandTint,
  },
  centered: { textAlign: "center" },
  tiles: { gap: spacing.sm, marginTop: spacing.xs },
  continue: { marginHorizontal: screenGutter, marginBottom: spacing.md },
});
