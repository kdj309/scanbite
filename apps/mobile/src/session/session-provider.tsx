import { useQuery } from "@tanstack/react-query";
import {
  ActivityIndicator,
  Button,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { signInAnonymously } from "@/api/client";
import { API_BASE_URL } from "@/api/config";
import { isSignedOut, readTokens } from "@/api/token-store";
import { SignedOutScreen } from "@/features/auth/signed-out-screen";
import { sessionQueryKey } from "./session-state";
import type { SessionProviderProps, SessionState } from "./session.types";
import { useTranslation } from "react-i18next";

/**
 * The stored session, or a new anonymous account on first open. Not after
 * the API refused the session: then the person chooses first.
 */
async function ensureSession(): Promise<SessionState> {
  if (await isSignedOut()) {
    return "signed-out";
  }
  if (!(await readTokens())) {
    await signInAnonymously();
  }
  return "ready";
}

/**
 * Makes sure there is a session before any screen renders, so the
 * household is saved from the first scan (no sign-up before scanning).
 */
export function SessionProvider({ children }: SessionProviderProps) {
  const { t } = useTranslation();
  const session = useQuery({
    queryKey: sessionQueryKey,
    queryFn: ensureSession,
    staleTime: Infinity,
    // Show "Try again" quickly; the user can retry themselves.
    retry: 1,
  });

  if (session.data === "signed-out") {
    return <SignedOutScreen />;
  }
  if (session.isSuccess) {
    return children;
  }
  return (
    <View style={styles.center}>
      {session.isError ? (
        <>
          <Text>{t("privacy.cantReach")}</Text>
          {__DEV__ && (
            <Text style={styles.detail}>
              {API_BASE_URL}
              {"\n"}
              {session.error.message}
            </Text>
          )}
          <Button
            title={t("common.tryAgain")}
            onPress={() => void session.refetch()}
          />
        </>
      ) : (
        <ActivityIndicator />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  detail: { color: "#5E5668", fontSize: 12, textAlign: "center" },
});
