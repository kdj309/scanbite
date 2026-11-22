import {
  appLanguageSchema,
  meResponseSchema,
  type AppLanguage,
} from "@foodscanner/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import * as SecureStore from "expo-secure-store";
import { api } from "@/api/client";
import { i18n } from "./i18n";
import { phoneLanguage } from "./languages";

const KEY = "scanbite.language";

export const languageQueryKey = ["language"] as const;

/**
 * The language chosen on this phone (design L-B), or null if never chosen
 * (then the phone's language is in use). Reading it also switches the app
 * to it, so screens never flash in another language.
 */
export function useStoredLanguage() {
  return useQuery({
    queryKey: languageQueryKey,
    queryFn: async (): Promise<AppLanguage | null> => {
      const parsed = appLanguageSchema.safeParse(
        await SecureStore.getItemAsync(KEY)
      );
      const stored = parsed.success ? parsed.data : null;
      if (stored && i18n.language !== stored) {
        await i18n.changeLanguage(stored);
      }
      return stored;
    },
    staleTime: Infinity,
    // A local read: retrying only keeps the screen blank longer.
    retry: false,
  });
}

/**
 * Keeps the account's language (which the API answers in) the same as the
 * app's: after choosing offline, starting again, or switching accounts.
 * Runs whenever the account loads; a failure is retried next time.
 */
export function useSyncAccountLanguage(
  accountLanguage: AppLanguage | null | undefined
) {
  const stored = useStoredLanguage();
  const showing = stored.data ?? phoneLanguage();
  useEffect(() => {
    if (accountLanguage === undefined || accountLanguage === showing) {
      return;
    }
    void saveOnAccount(showing);
  }, [accountLanguage, showing]);
}

function saveOnAccount(language: AppLanguage): Promise<unknown> {
  return api("/me/language", meResponseSchema.pick({ user: true }), {
    method: "PUT",
    body: { language },
  }).catch(() => undefined);
}

/**
 * Switch the app's language now and remember it on this phone and on the
 * account (so the API answers in it). The account save is best effort.
 */
export function useSetLanguage(): (language: AppLanguage) => Promise<void> {
  const queryClient = useQueryClient();
  return async (language) => {
    await SecureStore.setItemAsync(KEY, language);
    await i18n.changeLanguage(language);
    queryClient.setQueryData(languageQueryKey, language);
    void saveOnAccount(language);
  };
}
