import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Platform, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Bitey, Button, DotPattern, Text } from "@/components";
import { useFinishSetup } from "@/features/onboarding/setup-seen";
import { colors, shadows, spacing } from "@/theme";

/** Welcome: Bitey introduces itself, then set up the family or skip. */
export default function Welcome() {
  const { t } = useTranslation();
  const finishSetup = useFinishSetup();

  return (
    <View style={styles.screen}>
      <DotPattern />
      <SafeAreaView style={styles.safe}>
        <View style={styles.disc}>
          <Bitey size={140} />
        </View>
        <View style={styles.copy}>
          <Text variant="display" color="onBrand" style={styles.title}>
            {t("welcome.title")}
          </Text>
          <Text variant="bodyStrong" color="onBrand" style={styles.centered}>
            {t("welcome.body")}
          </Text>
        </View>
        <View style={styles.actions}>
          <Button
            title={t("welcome.setUp")}
            variant="mango"
            onPress={() => router.push("/onboarding/who")}
          />
          <Button
            title={t("welcome.justScan")}
            variant="link"
            onPress={() => void finishSetup("/")}
            style={styles.skip}
            textColor="onBrand"
          />
          {/* For someone reinstalling: their family comes back (design 0d).
              Android only until iPhone sign-in is set up. */}
          {Platform.OS === "android" && (
            <Button
              title={t("welcome.signIn")}
              variant="link"
              onPress={() =>
                router.push({
                  pathname: "/sign-in",
                  params: { from: "welcome" },
                })
              }
              style={styles.signIn}
              textColor="onBrand"
            />
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.brand },
  safe: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 22,
    padding: 30,
  },
  disc: {
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: shadows.raised,
  },
  copy: { gap: 10 },
  title: { fontSize: 32, lineHeight: 38, textAlign: "center" },
  centered: { textAlign: "center" },
  actions: { alignSelf: "stretch", gap: 10, marginTop: spacing.lg },
  skip: { alignSelf: "center" },
  signIn: { alignSelf: "center", marginTop: spacing.md, opacity: 0.85 },
});
