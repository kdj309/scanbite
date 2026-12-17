import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, StyleSheet } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Text } from "@/components";
import { colors, radii, spacing } from "@/theme";
import type { GoogleButtonProps } from "./auth.types";

/** Plain words, never a library's error code. */
export function signInError(error: Error, t: TFunction): string {
  if (__DEV__) {
    console.warn("Google sign-in failed", error);
  }
  return error.message.startsWith("Check your connection")
    ? t("auth.errorConnection")
    : t("auth.error");
}

/** White, with Google's "G" (design 11; Google's branding guidelines). */
export function GoogleButton({ onPress, loading }: GoogleButtonProps) {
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
});
