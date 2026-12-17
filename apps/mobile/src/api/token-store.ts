import type { AuthTokenResponse } from "@foodscanner/shared";
import * as SecureStore from "expo-secure-store";

const KEY = "scanbasket.session";
const SIGNED_OUT_KEY = "scanbasket.signed-out";

export type StoredTokens = {
  access_token: string;
  refresh_token: string;
  /** Epoch ms when the access token stops working. */
  expires_at: number;
};

export async function readTokens(): Promise<StoredTokens | null> {
  const raw = await SecureStore.getItemAsync(KEY);
  return raw ? (JSON.parse(raw) as StoredTokens) : null;
}

export async function saveTokens(
  response: AuthTokenResponse
): Promise<StoredTokens> {
  const tokens: StoredTokens = {
    access_token: response.access_token,
    refresh_token: response.refresh_token,
    expires_at: Date.now() + response.expires_in * 1000,
  };
  await SecureStore.setItemAsync(KEY, JSON.stringify(tokens));
  return tokens;
}

export function clearTokens(): Promise<void> {
  return SecureStore.deleteItemAsync(KEY);
}

/**
 * The API refused this phone's session (a rejected refresh). Until the
 * person chooses on the signed-out screen, the app shows that screen, not
 * a silent new account. Kept so it survives the app being closed there.
 */
export function markSignedOut(): Promise<void> {
  return SecureStore.setItemAsync(SIGNED_OUT_KEY, "true");
}

export async function isSignedOut(): Promise<boolean> {
  return (await SecureStore.getItemAsync(SIGNED_OUT_KEY)) === "true";
}

export function clearSignedOut(): Promise<void> {
  return SecureStore.deleteItemAsync(SIGNED_OUT_KEY);
}
