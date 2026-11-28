// Per-weight imports: the package root would bundle all seven weights.
import { Manrope_500Medium } from "@expo-google-fonts/manrope/500Medium";
import { Manrope_600SemiBold } from "@expo-google-fonts/manrope/600SemiBold";
import { Manrope_700Bold } from "@expo-google-fonts/manrope/700Bold";
import { Manrope_800ExtraBold } from "@expo-google-fonts/manrope/800ExtraBold";
import { NotoSansDevanagari_500Medium } from "@expo-google-fonts/noto-sans-devanagari/500Medium";
import { NotoSansDevanagari_600SemiBold } from "@expo-google-fonts/noto-sans-devanagari/600SemiBold";
import { NotoSansDevanagari_700Bold } from "@expo-google-fonts/noto-sans-devanagari/700Bold";
import { NotoSansDevanagari_800ExtraBold } from "@expo-google-fonts/noto-sans-devanagari/800ExtraBold";
import { NotoSansKannada_500Medium } from "@expo-google-fonts/noto-sans-kannada/500Medium";
import { NotoSansKannada_600SemiBold } from "@expo-google-fonts/noto-sans-kannada/600SemiBold";
import { NotoSansKannada_700Bold } from "@expo-google-fonts/noto-sans-kannada/700Bold";
import { NotoSansKannada_800ExtraBold } from "@expo-google-fonts/noto-sans-kannada/800ExtraBold";
import { QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { usePush } from "@/features/push/use-push";
import "@/i18n/i18n";
import { useMe } from "@/features/consent/api";
import { OutboxProvider } from "@/features/outbox/outbox-provider";
import { LanguageGate } from "@/i18n/language-gate";
import { useSyncAccountLanguage } from "@/i18n/language-store";
import { queryClient } from "@/query/query-client";
import { SessionProvider } from "@/session/session-provider";
import { colors } from "@/theme";

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  // Keys become the family names in theme/typography.ts.
  const [fontsLoaded, fontError] = useFonts({
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
    // Hindi and Kannada (i18n/fonts.ts).
    NotoSansDevanagari_500Medium,
    NotoSansDevanagari_600SemiBold,
    NotoSansDevanagari_700Bold,
    NotoSansDevanagari_800ExtraBold,
    NotoSansKannada_500Medium,
    NotoSansKannada_600SemiBold,
    NotoSansKannada_700Bold,
    NotoSansKannada_800ExtraBold,
  });
  // A font that fails to load falls back to the system font; don't block.
  const ready = fontsLoaded || fontError !== null;

  useEffect(() => {
    if (ready) {
      void SplashScreen.hideAsync();
    }
  }, [ready]);

  if (!ready) {
    return null;
  }
  return (
    <QueryClientProvider client={queryClient}>
      <LanguageGate>
        <SessionProvider>
          <AppStack />
        </SessionProvider>
      </LanguageGate>
    </QueryClientProvider>
  );
}

/** The screens, once there's a session (push registers with it). */
function AppStack() {
  usePush();
  // The API answers in the account's language: keep it the app's.
  const me = useMe();
  useSyncAccountLanguage(me.data?.user.language, me.dataUpdatedAt);
  return (
    // Label photos on their way outlive any one screen (design P-A, P-B).
    <OutboxProvider>
      <Stack
        screenOptions={{
          // Every screen draws its own top bar (design canvas).
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      />
    </OutboxProvider>
  );
}
