/** What the API needs from a Google sign-in (POST /auth/google). */
export interface GoogleIdentity {
  idToken: string;
  /** The raw nonce; the ID token carries its SHA-256. */
  nonce: string;
}

/** One reason to sign in, with its icon (design 11). */
export interface SignInPerk {
  icon: "family" | "phone" | "shield";
  text: string;
}

export interface SignedInProps {
  email: string | undefined;
}

export interface GoogleButtonProps {
  onPress: () => void;
  loading: boolean;
}
