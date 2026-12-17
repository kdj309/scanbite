import { authTokenResponseSchema, meResponseSchema } from "@foodscanner/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, signInWithoutSession } from "@/api/client";
import { clearSignedOut, clearTokens, saveTokens } from "@/api/token-store";
import { meQueryKey } from "@/features/consent/api";
import {
  clearSetupSeen,
  rememberSetupSeen,
} from "@/features/onboarding/setup-seen";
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

/**
 * "Continue with Google" on the signed-out screen. With no session to
 * link to, the API returns the account already tied to this Google
 * account, or a new, empty one. Resolves to whether a family came back
 * (null when the person backs out of Google's sheet). The app itself
 * comes back with `useLeaveSignedOut`.
 */
export function useSignBackIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const identity = await signInWithGoogle();
      if (!identity) {
        return null;
      }
      await signInWithoutSession("/auth/google", {
        id_token: identity.idToken,
        nonce: identity.nonce,
      });
      const me = await api("/me", meResponseSchema);
      const familyBack = me.household_members.length > 0;
      if (familyBack) {
        await rememberSetupSeen(queryClient);
      } else {
        await clearSetupSeen();
      }
      await clearSignedOut();
      return { familyBack };
    },
  });
}

/**
 * Leaves the signed-out screen: dropping every query (the session too)
 * opens the app again, on Home or, with no family, on setup. With no
 * stored session that's a new anonymous account ("Start fresh").
 */
export function useLeaveSignedOut(): (startFresh: boolean) => Promise<void> {
  const queryClient = useQueryClient();
  return async (startFresh) => {
    if (startFresh) {
      // A Google sign-in that failed after saving its session (say, /me
      // timed out) must not carry over: fresh means a new account.
      await clearTokens();
      await clearSetupSeen();
      await clearSignedOut();
    }
    await queryClient.resetQueries();
  };
}
