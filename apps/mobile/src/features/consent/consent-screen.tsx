import { router, type Href } from "expo-router";
import { Linking, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Bitey, Button, Icon, SpeechBubble, Text } from "@/components";
import { useFinishSetup } from "@/features/onboarding/setup-seen";
import { colors, radii, screenGutter, spacing } from "@/theme";
import { useAgreeToHealthInfo } from "./api";
import type { ConsentPoint, ConsentScreenProps } from "./consent.types";
import { WhatWeSave } from "./what-we-save";
import { useTranslation } from "react-i18next";

/**
 * The full privacy policy, linked from the notice. To be published before
 * launch (roadmap: Before launch).
 */
export const PRIVACY_POLICY_URL = "https://scanbasket.app/privacy";

const POINTS: readonly ConsentPoint[] = [
  { icon: "lock", text: "onlyFood" },
  { icon: "never", text: "neverSold" },
  { icon: "trash", text: "deleteAny" },
];

/**
 * Health info consent (design 0b, DPDP Act 2023): before anyone's health
 * info is entered. "I agree" and "I don't agree" are equally easy; declining
 * still leaves scanning with general results.
 */
export function ConsentScreen({
  next,
  returnAfter,
  fromSetup,
}: ConsentScreenProps) {
  const { t } = useTranslation();
  const agree = useAgreeToHealthInfo();
  const finishSetup = useFinishSetup();

  const onAgree = () =>
    agree.mutate(undefined, {
      onSuccess: () => {
        if (returnAfter) router.back();
        else router.replace(next as Href);
      },
    });
  const onDecline = () => {
    // From first-run setup, declining skips setup like "I'll just scan".
    if (fromSetup) {
      void finishSetup("/");
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.intro}>
        <Bitey size={72} />
        <SpeechBubble style={styles.bubble}>{t("consent.bubble")}</SpeechBubble>
      </View>
      <ScrollView style={styles.fill} contentContainerStyle={styles.body}>
        <Text variant="h1" accessibilityRole="header">
          {t("consent.title")}
        </Text>
        {POINTS.map((point) => (
          <View key={point.text} style={styles.point}>
            <View style={styles.iconTile}>
              <Icon name={point.icon} size={20} color={colors.brandText} />
            </View>
            <Text variant="title" style={styles.fill}>
              {t(`consent.${point.text}`)}
            </Text>
          </View>
        ))}
        <WhatWeSave />
      </ScrollView>
      <View style={styles.actions}>
        <Text variant="caption" style={styles.centered}>
          {t("consent.agreeBefore")}
          <Text
            variant="caption"
            color="brand"
            accessibilityRole="link"
            onPress={() => void Linking.openURL(PRIVACY_POLICY_URL)}
          >
            {t("consent.policy")}
          </Text>
          {t("consent.agreeAfter")}
        </Text>
        <Button
          title={t("consent.agree")}
          onPress={onAgree}
          loading={agree.isPending}
        />
        <Button
          title={t("consent.decline")}
          variant="secondary"
          onPress={onDecline}
          disabled={agree.isPending}
        />
        <Text variant="caption" style={styles.centered}>
          {t("consent.stillScan")}
        </Text>
        {agree.isError && (
          <Text
            variant="caption"
            accessibilityRole="alert"
            style={styles.centered}
          >
            {t("consent.saveFailed")}
          </Text>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  centered: { textAlign: "center" },
  intro: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
    paddingHorizontal: screenGutter,
    paddingTop: spacing.lg,
  },
  bubble: { flex: 1, marginBottom: 18 },
  body: {
    gap: 10,
    paddingHorizontal: screenGutter,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
  },
  point: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 10,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
  },
  iconTile: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.brandTint,
  },
  actions: {
    gap: 10,
    paddingHorizontal: screenGutter,
    paddingBottom: spacing.lg,
  },
});
