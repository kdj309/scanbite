import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/components";
import { SwipeToRemove } from "@/features/scans/swipe-to-remove";
import { colors, radii, severityColors, spacing } from "@/theme";
import { inProgress, needsYou } from "./outbox";
import { useOutbox } from "./outbox-provider";
import { OutboxThumb } from "./scanner-pill";
import type { InProgressRowProps, OutboxEntry } from "./outbox.types";

const amber = severityColors.yellow;

/** Home, above Recent scans: labels still on their way (design P-B). */
export function InProgress() {
  const { t } = useTranslation();
  const { entries, retry, remove } = useOutbox();
  // One row swiped open at a time.
  const [openId, setOpenId] = useState<string>();
  const shown = entries
    .filter(inProgress)
    .sort((a, b) => b.createdAt - a.createdAt);
  if (shown.length === 0) {
    return null;
  }

  function tryAgain(entry: OutboxEntry) {
    if (entry.stage === "not_sent") {
      retry(entry.id);
      return;
    }
    // Couldn't be read: new photos, taken where labels are taken.
    remove(entry.id);
    router.push({
      pathname: "/scan",
      params: {
        ...(entry.barcode === null
          ? {
              noBarcode: "1",
              ...(entry.replaces && { replaces: entry.replaces }),
            }
          : { label: entry.barcode }),
        ...(entry.memberId && { for: entry.memberId }),
      },
    });
  }

  return (
    <View style={styles.section}>
      <Text variant="h2" accessibilityRole="header">
        {t("outbox.inProgress")}
      </Text>
      <View style={styles.card}>
        {shown.map((entry, i) => {
          const row = (
            <InProgressRow entry={entry} onTryAgain={() => tryAgain(entry)} />
          );
          return (
            <View key={entry.id} style={i > 0 && styles.divider}>
              {needsYou(entry) ? (
                <SwipeToRemove
                  open={openId === entry.id}
                  onOpenChange={(open) =>
                    setOpenId((current) =>
                      open
                        ? entry.id
                        : current === entry.id
                          ? undefined
                          : current
                    )
                  }
                  onRemove={() => {
                    setOpenId(undefined);
                    remove(entry.id);
                  }}
                  label={t("scans.removeNamed", { name: entryName(entry, t) })}
                >
                  {row}
                </SwipeToRemove>
              ) : (
                row
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

function InProgressRow({ entry, onTryAgain }: InProgressRowProps) {
  const { t } = useTranslation();
  const stuck = needsYou(entry);
  const name = entryName(entry, t);
  const status = stuck ? t("outbox.couldntCheck") : t("outbox.checking");
  const content = (
    <>
      <OutboxThumb uri={entry.photos[0]} needsYou={stuck} size={48} />
      <View style={styles.text}>
        <Text variant="title">{name}</Text>
        <View style={styles.status}>
          {!stuck && <ActivityIndicator size="small" color={colors.brand} />}
          <Text variant="label" style={stuck ? styles.amberText : styles.grey}>
            {status}
          </Text>
        </View>
      </View>
      {stuck && (
        <View style={styles.retry}>
          <Text variant="label" style={styles.amberText}>
            {t("common.tryAgain")}
          </Text>
        </View>
      )}
    </>
  );
  // Only a label that needs you does anything on a tap.
  return stuck ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}. ${status}. ${t("common.tryAgain")}`}
      onPress={onTryAgain}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  ) : (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={`${name}. ${status}`}
    >
      {content}
    </View>
  );
}

function entryName(
  entry: OutboxEntry,
  t: ReturnType<typeof useTranslation>["t"]
): string {
  return entry.barcode === null
    ? t("outbox.labelCheck")
    : t("outbox.newProduct");
}

const styles = StyleSheet.create({
  section: { gap: spacing.xs },
  card: {
    paddingHorizontal: spacing.sm,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.hairline },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.6 },
  text: { flex: 1, minWidth: 0, gap: 2 },
  status: { flexDirection: "row", alignItems: "center", gap: 6 },
  grey: { color: colors.inkSecondary },
  amberText: { color: amber.onTint },
  retry: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: radii.md,
    backgroundColor: amber.tint,
  },
});
