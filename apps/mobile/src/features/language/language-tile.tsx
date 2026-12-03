import { Pressable, StyleSheet, View } from "react-native";
import { Icon, Text } from "@/components";
import { colors, radii, spacing } from "@/theme";
import type { LanguageTileProps } from "./language.types";

/** One language, written in its own script (designs L-B, L-C). */
export function LanguageTile({
  option,
  selected,
  onPress,
  compact = false,
}: LanguageTileProps) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${option.label}, ${option.english}`}
      onPress={onPress}
      style={[styles.tile, compact && styles.compact, selected && styles.on]}
    >
      <View style={[styles.glyph, selected && styles.glyphOn]}>
        {/* Each tile in its own script, whatever the app's language. */}
        <Text
          variant="h2"
          color={selected ? "onBrand" : "brand"}
          language={option.code}
        >
          {option.glyph}
        </Text>
      </View>
      <View style={styles.text}>
        <Text variant="h2" language={option.code}>
          {option.label}
        </Text>
        {!compact && (
          <Text variant="caption" language="en">
            {option.english}
          </Text>
        )}
      </View>
      <View style={[styles.radio, selected && styles.radioOn]}>
        {selected && <Icon name="check" size={12} color={colors.onBrand} />}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    minHeight: 72,
    paddingHorizontal: 18,
    paddingVertical: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 2,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
  },
  compact: { minHeight: 60, paddingVertical: spacing.sm },
  on: { borderColor: colors.brand, backgroundColor: colors.brandTint },
  glyph: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.brandTint,
  },
  glyphOn: { backgroundColor: colors.brand },
  text: { flex: 1 },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.inkSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  radioOn: { borderColor: colors.brand, backgroundColor: colors.brand },
});
