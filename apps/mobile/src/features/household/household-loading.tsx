import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Button, Text } from "@/components";
import { spacing } from "@/theme";
import type { HouseholdLoadingProps } from "./household.types";
import { useTranslation } from "react-i18next";

/** Until the family first loads: a spinner, or a retry if it couldn't. */
export function HouseholdLoading({ household }: HouseholdLoadingProps) {
  const { t } = useTranslation();
  if (!household.isError) {
    return <ActivityIndicator style={styles.center} />;
  }
  return (
    <View style={[styles.center, styles.error]}>
      <Text>{t("family.cantLoad")}</Text>
      <Button
        title={t("common.tryAgain")}
        variant="secondary"
        onPress={() => void household.refetch()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  error: { gap: spacing.sm, padding: spacing.lg },
});
