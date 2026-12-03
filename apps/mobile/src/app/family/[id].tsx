import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, IconButton, LinkRow, Text } from "@/components";
import {
  deleteMember,
  showRemovedMember,
  showSavedMember,
  updateMember,
  useHousehold,
} from "@/features/household/api";
import {
  editRequest,
  formFromMember,
  type MemberForm,
} from "@/features/household/edit-member";
import { hasHealthConsent, useMe } from "@/features/consent/api";
import { askHealthConsent } from "@/features/consent/ask";
import { HouseholdLoading } from "@/features/household/household-loading";
import { LanguageRow } from "@/features/language/language-row";
import { nameMissing } from "@/features/household/members";
import {
  AgePicker,
  AllergiesPicker,
  ConditionsPicker,
  NameField,
} from "@/features/household/profile-pickers";
import { colors, screenGutter, spacing } from "@/theme";
import type {
  EditFormProps,
  EditMemberParams,
} from "@/features/household/household.types";
import { useTranslation } from "react-i18next";

/** Edit one person: name, age, conditions, allergies; or remove them. */
export default function EditMember() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<EditMemberParams>();
  const household = useHousehold();
  const member = household.data?.members.find((m) => m.id === id);

  if (household.data === undefined) {
    return <HouseholdLoading household={household} />;
  }
  if (!member) {
    // Removed meanwhile (or a stale link).
    return (
      <SafeAreaView style={[styles.center, styles.gap]}>
        <Text>{t("family.goneNow")}</Text>
        <Button
          title={t("common.back")}
          variant="secondary"
          onPress={() => router.back()}
        />
      </SafeAreaView>
    );
  }
  // Keyed, so switching to another person starts a fresh form, and so
  // does health info changed elsewhere (withdrawn from Privacy & data):
  // a stale form would save the erased conditions back.
  const key = [member.id, ...member.conditions, "|", ...member.allergies];
  return <EditForm key={key.join(",")} member={member} />;
}

function EditForm({ member }: EditFormProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<MemberForm>(() => formFromMember(member));
  const [scrolled, setScrolled] = useState(false);
  const self = member.relationship === "self";
  const update = (patch: Partial<MemberForm>) =>
    setForm((current) => ({ ...current, ...patch }));

  const me = useMe();
  const save = useMutation({
    mutationFn: () => updateMember(member.id, editRequest(member, form)),
    onSuccess: (saved) => {
      showSavedMember(queryClient, saved);
      router.back();
    },
  });
  const remove = useMutation({
    mutationFn: () => deleteMember(member.id),
    // Back first: without them, this screen has no one left to show.
    onSuccess: () => {
      router.back();
      showRemovedMember(queryClient, member.id);
    },
  });
  const busy = save.isPending || remove.isPending;
  const error = save.error ?? remove.error;

  function confirmRemove() {
    Alert.alert(
      t("family.removeAsk", { name: member.name }),
      t("family.removeBody"),
      [
        { text: t("scanner.cancel"), style: "cancel" },
        {
          text: t("family.remove"),
          style: "destructive",
          onPress: () => remove.mutate(),
        },
      ]
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.safe} behavior="padding">
        {/* A line once scrolled, so content clearly passes under the bar. */}
        <View style={[styles.bar, scrolled && styles.barScrolled]}>
          <IconButton
            icon="chevronLeft"
            label={t("common.back")}
            onPress={() => router.back()}
          />
          <Text variant="h2">
            {self
              ? t("family.yourProfile")
              : t("person.editOther", { name: member.name })}
          </Text>
        </View>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={32}
          onScroll={(event) =>
            setScrolled(event.nativeEvent.contentOffset.y > 0)
          }
        >
          <NameField
            relationship={member.relationship}
            value={form.name}
            onChange={(name) => update({ name })}
          />
          <View style={styles.section}>
            <Text variant="h2">{t("person.ageTitle")}</Text>
            <AgePicker
              value={form.ageBand}
              onChange={(ageBand) => update({ ageBand })}
            />
          </View>
          <View style={styles.section}>
            <Text variant="h2">{t("family.conditionsTitle")}</Text>
            <ConditionsPicker
              value={form.conditions}
              onChange={(conditions) => update({ conditions })}
            />
          </View>
          <View style={styles.section}>
            <Text variant="h2">{t("family.allergiesTitle")}</Text>
            <AllergiesPicker
              value={form.allergies}
              onChange={(allergies) => update({ allergies })}
            />
          </View>
          {self && <LanguageRow />}
          {self && (
            <LinkRow
              icon="lock"
              label={t("family.privacy")}
              onPress={() => router.push("/privacy")}
            />
          )}
        </ScrollView>
        <View style={styles.footer}>
          {/* By the buttons, not the end of the form: always in view. */}
          {error && (
            <Text variant="caption" accessibilityRole="alert">
              {t("common.couldntSave", { message: error.message })}
            </Text>
          )}
          <Button
            title={t("family.saveChanges")}
            onPress={() => {
              // Health info needs "I agree" first (design 0b); renaming or
              // removing someone never does. Back here after, edits kept.
              const healthInfo =
                form.conditions.length > 0 || form.allergies.length > 0;
              if (healthInfo && !hasHealthConsent(me.data)) {
                askHealthConsent();
                return;
              }
              save.mutate();
            }}
            loading={save.isPending}
            disabled={busy || nameMissing(member.relationship, form.name)}
          />
          {!self && (
            <Button
              variant="danger"
              icon="trash"
              title={t("family.removeNamed", { name: member.name })}
              accessibilityHint={t("family.removeHint")}
              onPress={confirmRemove}
              disabled={busy}
            />
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  gap: { gap: spacing.sm, padding: screenGutter },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  content: {
    paddingHorizontal: screenGutter,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xl,
    gap: spacing.xl,
  },
  section: { gap: spacing.sm },
  footer: {
    gap: 10,
    paddingHorizontal: screenGutter,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  barScrolled: {
    backgroundColor: colors.background,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
});
