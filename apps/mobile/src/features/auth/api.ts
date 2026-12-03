import { authTokenResponseSchema } from "@foodscanner/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/client";
import { saveTokens } from "@/api/token-store";
import { meQueryKey } from "@/features/consent/api";
import { rememberSetupSeen } from "@/features/onboarding/setup-seen";
import { ignorePushError, refreshPushRegistration } from "@/features/push/push";
import { signInWithGoogle } from "./google";

/** Still true for the new account: the session (just saved), setup, the language. */
const KEEP_ON_SWITCH = new Set(["session", "setup-seen", "language"]);

/**
 * "Continue with Google" (design 11). The API links Google to this phone's
 * account (keeping the family), or after a reinstall moves the phone back
 * onto the account that already has it. Resolves to null when the person
 * backs out of Google's sheet.
 */
export function useGoogleSignIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const identity = await signInWithGoogle();
      if (!identity) {
        return null;
      }
      const session = await api("/auth/google", authTokenResponseSchema, {
        method: "POST",
        body: { id_token: identity.idToken, nonce: identity.nonce },
      });
      await saveTokens(session);
      return session;
    },
    onSuccess: async (session) => {
      if (!session) {
        return;
      }
      if (session.account_switched) {
        // A different account, with its own family and scans: set up
        // already, nothing cached here is its (so dropped, not just
        // refreshed), and push must point this phone at it.
        await rememberSetupSeen(queryClient);
        await queryClient.resetQueries({
          predicate: (query) => !KEEP_ON_SWITCH.has(String(query.queryKey[0])),
        });
        void refreshPushRegistration().catch(ignorePushError);
        return;
      }
      await queryClient.invalidateQueries({ queryKey: meQueryKey });
    },
  });
}
