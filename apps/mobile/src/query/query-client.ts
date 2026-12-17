import {
  focusManager,
  MutationCache,
  onlineManager,
  QueryCache,
  QueryClient,
} from "@tanstack/react-query";
import * as Network from "expo-network";
import { AppState, Platform } from "react-native";
import { ApiError, SessionExpiredError } from "@/api/client";
import { onSessionError } from "@/session/session-state";

/** A 4xx or an expired session fails the same way every time. */
function shouldRetry(failureCount: number, error: Error): boolean {
  if (error instanceof SessionExpiredError) {
    return false;
  }
  if (error instanceof ApiError && error.status < 500) {
    return false;
  }
  return failureCount < 2;
}

export const queryClient: QueryClient = new QueryClient({
  // A refused session, from any screen, opens the signed-out screen.
  queryCache: new QueryCache({
    onError: (error) => void onSessionError(queryClient, error),
  }),
  mutationCache: new MutationCache({
    onError: (error) => void onSessionError(queryClient, error),
  }),
  // Always send: offline, a request fails (and shows a retry) instead of
  // waiting silently on a connection status that can be wrong.
  defaultOptions: {
    queries: { retry: shouldRetry, networkMode: "always" },
    mutations: { networkMode: "always" },
  },
});

/** Refetch when the phone reconnects. */
onlineManager.setEventListener((setOnline) => {
  let initialised = false;
  const subscription = Network.addNetworkStateListener((state) => {
    initialised = true;
    setOnline(!!state.isConnected);
  });
  Network.getNetworkStateAsync()
    .then((state) => {
      if (!initialised) {
        setOnline(!!state.isConnected);
      }
    })
    .catch(() => {});
  return subscription.remove;
});

/** Refetch stale data when the app comes back to the foreground. */
AppState.addEventListener("change", (status) => {
  if (Platform.OS !== "web") {
    focusManager.setFocused(status === "active");
  }
});
