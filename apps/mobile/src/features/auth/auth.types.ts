import type { Href } from "expo-router";

/** What the API needs from a Google sign-in (POST /auth/google). */
export interface GoogleIdentity {
  idToken: string;
  /** The raw nonce; the ID token carries its SHA-256. */
  nonce: string;
}

/** One reason to sign in, with its icon (design 11). */
export interface SignInPerk {
  icon: "family" | "phone" | "shield";
  text: "perkSaved" | "perkNewPhone" | "perkNoPassword";
}

export interface SignedInProps {
  email: string | undefined;
  /** Where "next" goes, and what its button says. */
  next: Href;
  nextLabel: string;
}

/** Route params for /sign-in. `from: "welcome"`: opened over the welcome
 *  by someone reinstalling, so "Not now" goes back there. */
export type SignInParams = { from?: "welcome" };

export interface SignInScreenProps {
  fromWelcome: boolean;
}

export interface GoogleButtonProps {
  onPress: () => void;
  loading: boolean;
}

/** What the signed-out screen shows: the choice, then (family back) done. */
export type SignedOutStep = "choose" | "busy" | "back";
