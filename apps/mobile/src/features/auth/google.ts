import Constants from "expo-constants";
import * as Crypto from "expo-crypto";
import type { GoogleIdentity } from "./auth.types";

/**
 * Loaded when first needed, not at app start: importing it creates the
 * native module, and an older build (or Expo Go) without it would crash.
 */
const library = () => import("react-native-nitro-google-signin");

/**
 * The only file that knows which Google sign-in library we use
 * (react-native-nitro-google-signin, chosen 2026-11-22: free Credential
 * Manager and a custom nonce). Swapping libraries changes this file only.
 *
 * Each sign-in gets a fresh random nonce: Google puts its SHA-256 in the
 * ID token and the API checks the raw value against it, once.
 *
 * Returns null when the person backs out of Google's sheet.
 */
export async function signInWithGoogle(): Promise<GoogleIdentity | null> {
  const webClientId = Constants.expoConfig?.extra?.googleWebClientId as
    string | undefined;
  if (!webClientId) {
    throw new Error("Google sign-in isn’t set up in this build.");
  }
  const {
    GoogleOneTapSignIn,
    isCancelledResponse,
    isNoSavedCredentialFoundResponse,
    isSuccessResponse,
  } = await library();
  const nonce = randomHex(32);
  GoogleOneTapSignIn.configure({
    webClientId,
    nonce: await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      nonce
    ),
  });
  await GoogleOneTapSignIn.checkPlayServices();
  // Quietly with an account already used here, else Google's account sheet.
  let response = await GoogleOneTapSignIn.signIn();
  if (isNoSavedCredentialFoundResponse(response)) {
    response = await GoogleOneTapSignIn.createAccount();
  }
  if (isCancelledResponse(response) || !isSuccessResponse(response)) {
    return null;
  }
  return { idToken: response.data.idToken, nonce };
}

/** Forgets the Google session on this phone (after deleting the account). */
export async function signOutOfGoogle(): Promise<void> {
  const { GoogleOneTapSignIn } = await library();
  await GoogleOneTapSignIn.signOut();
}

function randomHex(bytes: number): string {
  return Array.from(Crypto.getRandomBytes(bytes), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}
