import { useLocalSearchParams } from "expo-router";
import type { SignInParams } from "@/features/auth/auth.types";
import { SignInScreen } from "@/features/auth/sign-in-screen";

/** "Back up your family" with Google (design 11); see SignInParams. */
export default function SignIn() {
  const { from } = useLocalSearchParams<SignInParams>();
  return <SignInScreen fromWelcome={from === "welcome"} />;
}
