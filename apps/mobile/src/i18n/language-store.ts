import {
  appLanguageSchema,
  meResponseSchema,
  type AppLanguage,
} from "@foodscanner/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";
import * as SecureStore from "expo-secure-store";
import { api } from "@/api/client";
import { i18n } from "./i18n";
import { phoneLanguage } from "./languages";

const KEY = "scanbasket.language";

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
  accountLanguage: AppLanguage | null | undefined,
  /** When the account last loaded: a failed save is retried on each load. */
  loadedAt: number
) {
  const saveOnAccount = useSaveOnAccount();
  const stored = useStoredLanguage();
  const showing = stored.data ?? phoneLanguage();
  useEffect(() => {
    if (accountLanguage === undefined || accountLanguage === showing) {
      return;
    }
    void saveOnAccount(showing);
  }, [accountLanguage, showing, saveOnAccount, loadedAt]);
}

/**
 * Saves the language on the account (best effort), then fetches again
 * everything the API wrote, now in that language.
 */
function useSaveOnAccount(): (language: AppLanguage) => Promise<void> {
  const queryClient = useQueryClient();
  // Stable, so the sync effect runs only when a language changes.
  return useCallback(
    async (language: AppLanguage) => {
      const saved = await api(
        "/me/language",
        meResponseSchema.pick({ user: true }),
        { method: "PUT", body: { language } }
      ).then(
        () => true,
        () => false
      );
      if (saved) {
        await queryClient.invalidateQueries({
          predicate: (query) => query.queryKey[0] !== languageQueryKey[0],
        });
      }
    },
    [queryClient]
  );
}

/**
 * Switch the app's language now and remember it on this phone. The root
 * layout's useSyncAccountLanguage then saves it on the account, which the
 * API answers in, and fetches the API's text again in the new language.
 */
export function useSetLanguage(): (language: AppLanguage) => Promise<void> {
  const queryClient = useQueryClient();
  // Saving on the account is useSyncAccountLanguage's job: it sees the
  // new choice differ from the account's and saves it, once.
  return async (language) => {
    await SecureStore.setItemAsync(KEY, language);
    await i18n.changeLanguage(language);
    queryClient.setQueryData(languageQueryKey, language);
  };
}
