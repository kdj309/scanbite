import type { TFunction } from "i18next";
import { router } from "expo-router";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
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
import type {
  GoogleButtonProps,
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

/** Plain words, never a library's error code. */
function signInError(error: Error, t: TFunction): string {
  if (__DEV__) {
    console.warn("Google sign-in failed", error);
  }
  return error.message.startsWith("Check your connection")
    ? t("auth.errorConnection")
    : t("auth.error");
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

/** White, with Google's "G" (design 11; Google's branding guidelines). */
function GoogleButton({ onPress, loading }: GoogleButtonProps) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("auth.google")}
      accessibilityState={{ busy: loading, disabled: loading }}
      disabled={loading}
      onPress={onPress}
      style={({ pressed }) => [styles.google, pressed && styles.googlePressed]}
    >
      {loading ? (
        <ActivityIndicator color={colors.brand} />
      ) : (
        <>
          <GoogleMark />
          <Text variant="button">Continue with Google</Text>
        </>
      )}
    </Pressable>
  );
}

function GoogleMark() {
  return (
    <Svg width={20} height={20} viewBox="0 0 48 48">
      <Path
        fill="#EA4335"
        d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z"
      />
      <Path
        fill="#4285F4"
        d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z"
      />
      <Path
        fill="#FBBC05"
        d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z"
      />
      <Path
        fill="#34A853"
        d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.1-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z"
      />
    </Svg>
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
  google: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    minHeight: 56,
    borderRadius: radii.lg,
    borderWidth: 2,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
    boxShadow: `0 4px 0 ${colors.hairline}`,
  },
  googlePressed: {
    transform: [{ translateY: 2 }],
    boxShadow: `0 2px 0 ${colors.hairline}`,
  },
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
