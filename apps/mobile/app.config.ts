import type { ConfigContext, ExpoConfig } from "expo/config";

/**
 * app.json, plus what needs the Firebase config (google-services.json):
 * Android push, and Google sign-in, whose plugin refuses to run without
 * it. The file stays out of git: EAS gets it as the GOOGLE_SERVICES_JSON
 * file variable (eas env:create --type file). Without it, Android still
 * builds, just without push or Google sign-in.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;
  if (!googleServicesFile) {
    return config as ExpoConfig;
  }
  return {
    ...(config as ExpoConfig),
    android: { ...config.android, googleServicesFile },
    plugins: [...(config.plugins ?? []), "react-native-nitro-google-signin"],
  };
};
