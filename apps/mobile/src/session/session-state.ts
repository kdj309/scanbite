import type { QueryClient } from "@tanstack/react-query";
import { SessionExpiredError } from "@/api/client";
import { isSignedOut } from "@/api/token-store";
import { languageQueryKey } from "@/i18n/language-store";
import type { SessionState } from "./session.types";

export const sessionQueryKey = ["session"] as const;

/** Kept when the old account's data is dropped: not tied to an account. */
const KEEP = new Set<string>([sessionQueryKey[0], languageQueryKey[0]]);

/**
 * Any query or mutation that fails because the API refused the session
 * swaps the whole app for the signed-out screen and drops what the old
 * account had cached. Only for a refusal (recorded on a 401 refresh), not
 * a session cleared on purpose, as when an account is deleted.
 */
export async function onSessionError(
  queryClient: QueryClient,
  error: Error
): Promise<void> {
  if (!(error instanceof SessionExpiredError) || !(await isSignedOut())) {
    return;
  }
  if (queryClient.getQueryData(sessionQueryKey) === "signed-out") {
    return; // already showing it
  }
  queryClient.setQueryData<SessionState>(sessionQueryKey, "signed-out");
  queryClient.removeQueries({
    predicate: (query) => !KEEP.has(String(query.queryKey[0])),
  });
}
