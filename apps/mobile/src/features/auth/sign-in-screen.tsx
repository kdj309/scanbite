import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Bitey,
  Button,
  DotPattern,
  Icon,
  IconButton,
  Text,
} from "@/components";
import { colors, radii, screenGutter, severityColors, spacing } from "@/theme";
import { useGoogleSignIn } from "./api";
import { GoogleButton, signInError } from "./google-button";
import type {
  SignedInProps,
  SignInPerk,
  SignInScreenProps,
} from "./auth.types";
import { useTranslation } from "react-i18next";

const PERKS: readonly SignInPerk[] = [
  { icon: "family", text: "perkSaved" },
  { icon: "phone", text: "perkNewPhone" },
  { icon: "shield", text: "perkNoPassword" },
];

/**
 * "Back up your family" (design 11): offered after family setup, never
 * before a first scan. Google only for now; Apple joins on iPhone with the
 * Apple developer account.
 */
export function SignInScreen({ fromWelcome }: SignInScreenProps) {
  const { t } = useTranslation();
  const signIn = useGoogleSignIn();
  const done = signIn.data != null;
  const leave = () => (fromWelcome ? router.back() : router.replace("/"));
  // From the welcome, a new Google account has no family yet: set it up.
  const newFromWelcome = fromWelcome && !signIn.data?.account_switched;

  let title: string = t("auth.title");
  let subtitle: string = t("auth.subtitle");
  if (signIn.isPending) {
    title = t("auth.pendingTitle");
    subtitle = t("auth.pendingSubtitle");
  } else if (signIn.data?.account_switched) {
    // This Google account already had a family (e.g. after a reinstall).
    title = t("auth.backTitle");
    subtitle = t("auth.backSubtitle");
  } else if (done) {
    title = t("auth.doneTitle");
    subtitle = t("auth.doneSubtitle");
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <DotPattern />
        <SafeAreaView edges={["top"]} style={styles.headerContent}>
          <IconButton
            icon="close"
            label={t("common.close")}
            color={colors.onBrand}
            onPress={leave}
            style={styles.close}
          />
          <View style={styles.biteyDisc}>
            <Bitey size={80} />
          </View>
          <Text variant="h1" color="onBrand" style={styles.centered}>
            {title}
          </Text>
          <Text variant="bodyStrong" color="onBrand" style={styles.centered}>
            {subtitle}
          </Text>
        </SafeAreaView>
      </View>
      <SafeAreaView edges={["bottom"]} style={styles.sheet}>
        {done ? (
          <SignedIn
            email={signIn.data?.user.email}
            next={newFromWelcome ? "/onboarding/who" : "/"}
            nextLabel={
              newFromWelcome ? t("auth.setUpFamily") : t("auth.startScanning")
            }
          />
        ) : (
          <>
            <View style={styles.perks}>
              {PERKS.map((perk) => (
                <View key={perk.text} style={styles.perk}>
                  <View style={styles.perkIcon}>
                    <Icon name={perk.icon} size={20} color={colors.brandText} />
                  </View>
                  <Text variant="title">{t(`auth.${perk.text}`)}</Text>
                </View>
              ))}
            </View>
            <View style={styles.actions}>
              {signIn.isError && (
                <Text variant="caption" accessibilityRole="alert">
                  {signInError(signIn.error, t)}
                </Text>
              )}
              <GoogleButton
                onPress={() => signIn.mutate()}
                loading={signIn.isPending}
              />
              <Button
                title={t("auth.notNow")}
                variant="link"
                onPress={leave}
                disabled={signIn.isPending}
                style={styles.notNow}
                textColor="secondary"
              />
            </View>
          </>
        )}
      </SafeAreaView>
    </View>
  );
}

function SignedIn({ email, next, nextLabel }: SignedInProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.signedIn}>
      <View style={styles.tick}>
        <Icon name="check" size={40} color={colors.onBrand} />
      </View>
      <Text variant="h2" style={styles.centered}>
        {email ? t("auth.signedInAs", { email }) : t("auth.signedIn")}
      </Text>
      <Text color="secondary" style={styles.centered}>
        {t("auth.anyPhone")}
      </Text>
      <Button
        title={nextLabel}
        onPress={() => router.replace(next)}
        style={styles.start}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    backgroundColor: colors.brand,
    overflow: "hidden",
    paddingBottom: 46,
  },
  headerContent: {
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: screenGutter,
  },
  close: { alignSelf: "flex-start" },
  biteyDisc: {
    width: 110,
    height: 110,
    borderRadius: 55,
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
  perks: { gap: 14 },
  perk: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  perkIcon: {
    width: 36,
    height: 36,
    borderRadius: radii.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.brandTint,
  },
  actions: { marginTop: "auto", gap: 10 },

  notNow: { alignSelf: "center" },
  signedIn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  tick: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: severityColors.green.solid,
  },
  start: { alignSelf: "stretch", marginTop: "auto" },
});
