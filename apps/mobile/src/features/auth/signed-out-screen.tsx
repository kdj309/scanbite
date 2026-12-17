import { StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { Bitey, Button, DotPattern, Text } from "@/components";
import { colors, radii, screenGutter, spacing } from "@/theme";
import { useLeaveSignedOut, useSignBackIn } from "./api";
import type { SignedOutStep } from "./auth.types";
import { GoogleButton, signInError } from "./google-button";

/**
 * Shown instead of the app once the API refuses this phone's session
 * (design SO): unused too long, signed out everywhere, or deleted on
 * another phone. Google brings a backed-up family back; Start fresh makes
 * a new, empty account.
 */
export function SignedOutScreen() {
  const { t } = useTranslation();
  const signIn = useSignBackIn();
  const leave = useLeaveSignedOut();

  const signInWithGoogle = () =>
    signIn.mutate(undefined, {
      onSuccess: (result) => {
        // No family on this Google account: straight on to setup.
        if (result && !result.familyBack) {
          void leave(false);
        }
      },
    });

  let step: SignedOutStep = "choose";
  if (signIn.isPending) {
    step = "busy";
  } else if (signIn.data?.familyBack) {
    step = "back";
  }
  const title = {
    choose: t("signedOut.title"),
    busy: t("auth.pendingTitle"),
    back: t("auth.backTitle"),
  }[step];

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <DotPattern />
        <SafeAreaView edges={["top"]} style={styles.headerContent}>
          <View style={styles.biteyDisc}>
            <Bitey size={100} />
          </View>
          <Text
            variant="h1"
            color="onBrand"
            style={styles.centered}
            accessibilityRole="header"
          >
            {title}
          </Text>
        </SafeAreaView>
      </View>
      <SafeAreaView edges={["bottom"]} style={styles.sheet}>
        {step === "back" ? (
          <View style={styles.actions}>
            <Text variant="h2" style={styles.centered}>
              {t("signedOut.familyBack")}
            </Text>
            <Button
              title={t("signedOut.goHome")}
              onPress={() => leave(false)}
            />
          </View>
        ) : (
          <View style={styles.actions}>
            {signIn.isError && (
              <Text variant="caption" accessibilityRole="alert">
                {signInError(signIn.error, t)}
              </Text>
            )}
            <GoogleButton
              onPress={signInWithGoogle}
              loading={signIn.isPending}
            />
            <Text variant="caption" color="secondary" style={styles.centered}>
              {t("signedOut.hint")}
            </Text>
            <Button
              title={t("signedOut.startFresh")}
              variant="link"
              onPress={() => leave(true)}
              disabled={signIn.isPending}
              style={styles.startFresh}
            />
          </View>
        )}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    backgroundColor: colors.brand,
    overflow: "hidden",
    paddingBottom: 60,
  },
  headerContent: {
    alignItems: "center",
    gap: spacing.md,
    paddingTop: 72,
    paddingHorizontal: screenGutter,
  },
  biteyDisc: {
    width: 140,
    height: 140,
    borderRadius: 70,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  centered: { textAlign: "center" },
  sheet: {
    flex: 1,
    marginTop: -26,
    paddingHorizontal: 22,
    paddingTop: spacing.xl,
    paddingBottom: spacing.md,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    backgroundColor: colors.background,
  },
  actions: { marginTop: "auto", gap: 10 },
  startFresh: { alignSelf: "center", marginTop: spacing.xs },
});
