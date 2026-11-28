import { Pressable, StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Text } from "@/components";
import { colors, minTouchTarget, radii, spacing } from "@/theme";
import type { ZoomChipProps, ZoomStep } from "./scanner.types";

const STEPS: readonly ZoomStep[] = [1, 2];

/**
 * expo-camera's `zoom` is a 0–1 share of the phone's zoom range, not a
 * multiple: Android zooms to share × the phone's maximum (often 8×), iPhone
 * to maximum^share (often 16×). 0.25 is about 2× on those typical phones;
 * on phones with a bigger maximum it's closer. Phones can't focus closer
 * than 10–15 cm: zooming lets small packs fill the frame from a distance
 * that's still in focus.
 */
export const CAMERA_ZOOM: Record<ZoomStep, number> = { 1: 0, 2: 0.25 };

/** "1× / 2×" under the frame (designs Z-A, Z-B). Always starts at 1×. */
export function ZoomChip({ step, onChange }: ZoomChipProps) {
  const { t } = useTranslation();
  return (
    <View
      style={styles.chip}
      accessibilityRole="radiogroup"
      accessibilityLabel={t("scanner.zoom")}
    >
      {STEPS.map((option) => {
        const on = option === step;
        return (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(option)}
            style={[styles.step, on && styles.stepOn]}
          >
            <Text variant="button" style={on ? styles.textOn : styles.text}>
              {`${option}×`}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: "center",
    flexDirection: "row",
    padding: spacing.xxs,
    borderRadius: radii.pill,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  step: {
    minWidth: 52,
    minHeight: minTouchTarget,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.pill,
  },
  stepOn: { backgroundColor: colors.mango },
  text: { color: colors.onBrand },
  textOn: { color: colors.ink },
});
