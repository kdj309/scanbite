import { useTranslation } from "react-i18next";
import {
  Text as RNText,
  StyleSheet,
  type TextProps as RNTextProps,
} from "react-native";
import { scriptFont, scriptLineHeight } from "@/i18n/fonts";
import { colors, severityColors, textStyles, type TextVariant } from "@/theme";

export type TextColor = "ink" | "secondary" | "brand" | "onBrand" | "danger";

const COLOR_VALUES: Record<TextColor, string> = {
  ink: colors.ink,
  secondary: colors.inkSecondary,
  brand: colors.brandText,
  onBrand: colors.onBrand,
  /** Destructive actions ("Remove"); 8:1 on the background. */
  danger: severityColors.red.solid,
};

/** Captions are secondary text in the design; everything else is ink. */
const DEFAULT_COLOR: Partial<Record<TextVariant, TextColor>> = {
  caption: "secondary",
};

/** Screen readers announce these as headings, for jumping between sections. */
const HEADING_VARIANTS = new Set<TextVariant>(["display", "h1", "h2"]);

/**
 * Text grows with the phone's font size setting. The big styles stop at
 * 1.5×: they're already large and would otherwise push content off screen.
 */
const MAX_FONT_SCALE: Partial<Record<TextVariant, number>> = {
  display: 1.5,
  h1: 1.5,
};

export type TextProps = RNTextProps & {
  variant?: TextVariant;
  color?: TextColor;
  /** Draw in this language's script instead of the app's ("हिन्दी" on a tile). */
  language?: string;
};

export function Text({
  variant = "body",
  color,
  language,
  style,
  ...rest
}: TextProps) {
  const { i18n } = useTranslation();
  const script = language ?? i18n.language;
  // A caller's own font or line height still needs the script's version:
  // Hindi and Kannada are drawn in Noto Sans, with taller lines.
  const merged = StyleSheet.flatten([textStyles[variant], style]);
  return (
    <RNText
      accessibilityRole={HEADING_VARIANTS.has(variant) ? "header" : undefined}
      maxFontSizeMultiplier={MAX_FONT_SCALE[variant]}
      // Android's default ("highQuality") breaks lines with wider metrics
      // than it measured with, so with the Noto fonts the last word of a
      // snug label ("सामान्य तौर पर: सावधान") wrapped out of sight.
      textBreakStrategy="simple"
      {...rest}
      style={[
        { color: COLOR_VALUES[color ?? DEFAULT_COLOR[variant] ?? "ink"] },
        merged,
        {
          fontFamily: scriptFont(merged.fontFamily ?? "", script),
          lineHeight: merged.lineHeight
            ? scriptLineHeight(merged.lineHeight, script)
            : undefined,
        },
      ]}
    />
  );
}
