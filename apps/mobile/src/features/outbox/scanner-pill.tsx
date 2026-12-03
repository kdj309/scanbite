import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { Bitey, Icon, Text } from "@/components";
import { colors, radii, severityColors, shadows, spacing } from "@/theme";
import { pillSummary } from "./outbox";
import { useOutbox } from "./outbox-provider";
import type {
  OutboxThumbProps,
  ReadyBannerProps,
  ScannerPillProps,
} from "./outbox.types";

const amber = severityColors.yellow;

/**
 * Top of the scanner: labels still being checked, or that need you
 * (design P-A). Tap to see one in front, or to send unsent ones again.
 */
export function ScannerPill({ onOpen }: ScannerPillProps) {
  const { t } = useTranslation();
  const { entries, retry } = useOutbox();
  const summary = pillSummary(entries);
  if (!summary) {
    return null;
  }
  const { kind, count, latest } = summary;
  const needsYou = kind === "needsYou";
  const text = needsYou
    ? t("outbox.couldntCheckCount", { count })
    : t("outbox.checkingCount", { count });

  function press() {
    const unsent = entries.filter((entry) => entry.stage === "not_sent");
    // Every unsent label goes again: the connection is likely back for all.
    unsent.forEach((entry) => retry(entry.id));
    if (unsent.length === 0 || latest.stage !== "not_sent") {
      onOpen(latest.id);
    }
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={needsYou ? `${text}. ${t("common.tryAgain")}` : text}
      onPress={press}
      style={[styles.pill, needsYou && styles.pillAmber]}
    >
      <OutboxThumb uri={latest.photos[0]} needsYou={false} size={30} />
      {!needsYou && <ActivityIndicator size="small" color={colors.brand} />}
      <Text variant="label" style={needsYou && styles.amberText}>
        {text}
      </Text>
      {needsYou && (
        <Text variant="label" style={[styles.amberText, styles.underline]}>
          {t("common.tryAgain")}
        </Text>
      )}
    </Pressable>
  );
}

/** "Product ready · See it", over the scanner (design S10, "ready"). */
export function ReadyBanner({ since, onOpen }: ReadyBannerProps) {
  const { t } = useTranslation();
  const { entries } = useOutbox();
  // The one that finished last.
  const ready = entries
    .filter((entry) => entry.stage === "ready" && (entry.readyAt ?? 0) >= since)
    .reduce<(typeof entries)[number] | undefined>(
      (last, entry) =>
        last && (last.readyAt ?? 0) > (entry.readyAt ?? 0) ? last : entry,
      undefined
    );
  if (!ready) {
    return null;
  }
  const text =
    ready.barcode === null ? t("label.labelChecked") : t("label.productReady");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${text}. ${t("label.seeIt")}`}
      onPress={() => onOpen(ready)}
      style={styles.banner}
    >
      <View style={styles.bannerIcon}>
        <Bitey size={30} />
      </View>
      <Text variant="title" style={styles.fill}>
        {text}
      </Text>
      <Text variant="label" color="brand">
        {t("label.seeIt")}
      </Text>
    </Pressable>
  );
}

/** The label's first photo, kept until it's done. */
export function OutboxThumb({ uri, needsYou, size }: OutboxThumbProps) {
  const box = { width: size, height: size, borderRadius: size * 0.27 };
  return (
    <View style={box}>
      <View style={[styles.thumb, box]}>
        {uri ? (
          <Image source={{ uri }} style={styles.image} />
        ) : (
          <Icon name="label" size={18} color={colors.inkSecondary} />
        )}
      </View>
      {needsYou && (
        <View style={styles.mark}>
          <Icon name="exclaim" size={10} color={amber.onSolid} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pill: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 44,
    paddingVertical: 6,
    paddingLeft: 8,
    paddingRight: 14,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    boxShadow: shadows.float,
  },
  pillAmber: { backgroundColor: amber.tint },
  amberText: { color: amber.onTint },
  underline: { textDecorationLine: "underline" },
  thumb: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    backgroundColor: colors.hairline,
  },
  image: { width: "100%", height: "100%" },
  mark: {
    position: "absolute",
    right: -5,
    bottom: -5,
    width: 18,
    height: 18,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 9,
    borderWidth: 2,
    borderColor: colors.surface,
    backgroundColor: amber.solid,
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: spacing.sm,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    boxShadow: "0 8px 20px rgba(0,0,0,0.25)",
  },
  bannerIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.brand,
  },
});
