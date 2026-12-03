import { router, Stack } from "expo-router";
import {
  Alert,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Card, Icon, IconButton, LinkRow, Text } from "@/components";
import { useMe, useWithdrawHealthConsent } from "@/features/consent/api";
import { askHealthConsent } from "@/features/consent/ask";
import { PRIVACY_POLICY_URL } from "@/features/consent/consent-screen";
import { colors, screenGutter, severityColors, spacing } from "@/theme";
import { useDeleteAccount, useStartAgain } from "./api";
import type {
  AccountCardProps,
  AccountDeletedProps,
  ConsentCardProps,
} from "./privacy.types";
import { useOutbox } from "@/features/outbox/outbox-provider";
import { useTranslation } from "react-i18next";

/** The policy's "Contact and grievances" section. */
const CONTACT_URL = `${PRIVACY_POLICY_URL}#contact`;

/**
 * Privacy & data (design 13b), from Family and Your profile: health-info
 * consent (withdraw), the policy and contact, and deleting the account.
 */
export function PrivacyScreen() {
  const { t } = useTranslation();
  const me = useMe();
  const remove = useDeleteAccount();
  const outbox = useOutbox();
  const startAgain = useStartAgain();

  if (remove.isSuccess) {
    return <AccountDeleted onStartAgain={startAgain} />;
  }

  function confirmDelete() {
    Alert.alert(t("privacy.deleteTitle"), t("privacy.deleteBody"), [
      { text: t("privacy.cancel"), style: "cancel" },
      {
        text: t("privacy.deleteAccount"),
        style: "destructive",
        // Labels on their way belonged to that account: none carry over.
        onPress: () => remove.mutate(undefined, { onSuccess: outbox.clear }),
      },
    ]);
  }

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.bar}>
        <IconButton
          icon="chevronLeft"
          label={t("common.back")}
          onPress={() => router.back()}
        />
        <Text variant="h2" accessibilityRole="header">
          {t("privacy.title")}
        </Text>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {me.data && (
          <>
            <Text variant="label" color="secondary" style={styles.section}>
              {t("privacy.account")}
            </Text>
            <AccountCard user={me.data.user} />
          </>
        )}
        <Text variant="label" color="secondary" style={styles.section}>
          {t("privacy.health")}
        </Text>
        {me.data ? (
          // Any agreement on record, even to an older notice: health info
          // saved under it can still be withdrawn.
          <ConsentCard consent={me.data.user.health_consent} />
        ) : (
          <Card>
            <Text variant="caption">
              {me.isError ? t("privacy.cantLoad") : t("privacy.loading")}
            </Text>
          </Card>
        )}
        <Text variant="label" color="secondary" style={styles.section}>
          {t("privacy.policyHelp")}
        </Text>
        <LinkRow
          icon="lock"
          label={t("consent.policy")}
          onPress={() => void Linking.openURL(PRIVACY_POLICY_URL)}
        />
        <LinkRow
          icon="question"
          label={t("privacy.contact")}
          onPress={() => void Linking.openURL(CONTACT_URL)}
        />
      </ScrollView>
      <View style={styles.footer}>
        {remove.isError && (
          <Text variant="caption" accessibilityRole="alert">
            {t("privacy.deleteFailed", { message: remove.error.message })}
          </Text>
        )}
        <Button
          title={t("privacy.deleteAccount")}
          variant="danger"
          onPress={confirmDelete}
          loading={remove.isPending}
        />
      </View>
    </SafeAreaView>
  );
}

/**
 * Backed up with Google (and as whom), or not, with a way to do it
 * (design 13b). No sign-out: in a scan-first app it would only start an
 * empty account; Delete account is the way out.
 */
function AccountCard({ user }: AccountCardProps) {
  const { t } = useTranslation();
  if (user.auth_provider !== "anonymous") {
    return (
      <Card style={styles.card}>
        <View style={styles.status}>
          <View style={[styles.dot, styles.dotOn]}>
            <Icon name="check" size={14} color={colors.onBrand} />
          </View>
          <Text variant="h2">{t("privacy.backedUp")}</Text>
        </View>
        {user.email && (
          <Text variant="caption" style={styles.indent}>
            {t("auth.signedInAs", { email: user.email })}
          </Text>
        )}
      </Card>
    );
  }
  return (
    <Card style={styles.card}>
      <View style={styles.status}>
        <View style={[styles.dot, styles.dotWarn]}>
          <Icon name="exclaim" size={14} color={colors.ink} />
        </View>
        <Text variant="h2">{t("privacy.notBackedUp")}</Text>
      </View>
      <Text variant="caption" style={styles.indent}>
        {t("privacy.reinstallLoses")}
      </Text>
      {/* Android only until iPhone sign-in is set up. */}
      {Platform.OS === "android" && (
        <Button
          title={t("privacy.backUpGoogle")}
          variant="link"
          onPress={() => router.push("/sign-in")}
          style={styles.indent}
        />
      )}
    </Card>
  );
}

/** Agreed (with the date) and Withdraw, or not agreed and Review. */
function ConsentCard({ consent }: ConsentCardProps) {
  const { t, i18n } = useTranslation();
  const withdraw = useWithdrawHealthConsent();

  function confirmWithdraw() {
    Alert.alert(t("privacy.withdrawTitle"), t("privacy.withdrawBody"), [
      { text: t("privacy.cancel"), style: "cancel" },
      {
        text: t("privacy.withdraw"),
        style: "destructive",
        onPress: () => withdraw.mutate(),
      },
    ]);
  }

  if (!consent) {
    return (
      <Card style={styles.card}>
        <View style={styles.status}>
          <View style={[styles.dot, styles.dotOff]}>
            <Icon name="close" size={14} color={colors.onBrand} />
          </View>
          <Text variant="h2">{t("privacy.notAgreed")}</Text>
        </View>
        <Text variant="caption" style={styles.indent}>
          {t("privacy.general")}
        </Text>
        <Button
          title={t("privacy.review")}
          variant="link"
          onPress={askHealthConsent}
          style={styles.indent}
        />
      </Card>
    );
  }
  return (
    <Card style={styles.card}>
      <View style={styles.status}>
        <View style={[styles.dot, styles.dotOn]}>
          <Icon name="check" size={14} color={colors.onBrand} />
        </View>
        <Text variant="h2">{t("privacy.agreed")}</Text>
      </View>
      <Text variant="caption" style={styles.indent}>
        {agreedOn(consent.agreed_at, i18n.language)}
      </Text>
      {withdraw.isError && (
        <Text variant="caption" accessibilityRole="alert" style={styles.indent}>
          {t("privacy.withdrawFailed", { message: withdraw.error.message })}
        </Text>
      )}
      <Button
        title={t("privacy.withdrawConsent")}
        variant="link"
        onPress={confirmWithdraw}
        loading={withdraw.isPending}
        style={styles.indent}
      />
    </Card>
  );
}

/** "19 Nov 2026". */
function agreedOn(iso: string, language: string): string {
  return new Date(iso).toLocaleDateString(`${language}-IN`, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function AccountDeleted({ onStartAgain }: AccountDeletedProps) {
  const { t } = useTranslation();
  return (
    <SafeAreaView style={[styles.screen, styles.done]}>
      {/* No way back: the screens behind belong to the deleted account. */}
      <Stack.Screen options={{ gestureEnabled: false }} />
      <View style={[styles.dot, styles.dotBig]}>
        <Icon name="check" size={30} color={colors.onBrand} />
      </View>
      <Text variant="h1" accessibilityRole="header">
        {t("privacy.deleted")}
      </Text>
      <Text variant="caption">{t("privacy.allGone")}</Text>
      <Button
        title={t("privacy.startAgain")}
        onPress={onStartAgain}
        style={styles.startAgain}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  content: {
    gap: 10,
    paddingHorizontal: screenGutter,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
  },
  section: {
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginTop: spacing.sm,
    marginHorizontal: spacing.xxs,
  },
  card: { gap: spacing.xxs },
  status: { flexDirection: "row", alignItems: "center", gap: 10 },
  dot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  dotOn: { backgroundColor: severityColors.green.solid },
  dotOff: { backgroundColor: colors.inkSecondary },
  dotWarn: { backgroundColor: severityColors.yellow.solid },
  dotBig: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.brand,
  },
  indent: { marginLeft: 38 },
  footer: {
    gap: 10,
    paddingHorizontal: screenGutter,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  done: {
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
  },
  startAgain: { alignSelf: "stretch", marginTop: spacing.sm },
});
