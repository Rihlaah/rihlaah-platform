import { clearLocaleCookie, writeLocaleCookie } from '@/lib/i18n/locale-cookie';
import { type EnabledLocale, isEnabledLocale } from '@/lib/i18n/locale-registry';
import { resolveLocale } from '@/lib/i18n/resolve-locale';
import {
  fetchOwnUserLocale,
  saveOwnUserLocale,
  type UserLocale,
} from '@/lib/repositories/locale/user-locale-repository';

import type { SupabaseClient } from '@supabase/supabase-js';

// Card #703 (CONTRACT section 4): browser side of the language preference.
// The profile (user_locales) holds the choice; the rihlaah_locale cookie is
// its copy that the server reads on every request.

export type LocaleChoice = EnabledLocale | 'automatic';

function applyCookie(preferredLocale: string | null): void {
  if (isEnabledLocale(preferredLocale)) {
    writeLocaleCookie(preferredLocale);
  } else {
    clearLocaleCookie();
  }
}

// Automatic mode: remember the browser language for e-mails when it changed.
async function rememberBrowserLanguage(
  supabase: SupabaseClient,
  stored: UserLocale | null,
  browserLanguages: readonly string[],
): Promise<void> {
  const resolved = resolveLocale(browserLanguages);
  if (stored?.preferredLocale || stored?.lastResolvedLocale === resolved) {
    return;
  }
  await saveOwnUserLocale(supabase, { preferredLocale: null, lastResolvedLocale: resolved });
}

/**
 * After sign-in: the cookie follows the profile (set, or cleared for
 * automatic). Answers the choice the cookie now follows, or null when the
 * sync was skipped. Never throws; on a failed read the cookie stays as it is.
 */
export async function syncLocaleAfterSignIn(
  supabase: SupabaseClient,
  browserLanguages: readonly string[],
): Promise<LocaleChoice | null> {
  try {
    const stored = await fetchOwnUserLocale(supabase);
    applyCookie(stored?.preferredLocale ?? null);
    await rememberBrowserLanguage(supabase, stored, browserLanguages);
    return isEnabledLocale(stored?.preferredLocale) ? stored.preferredLocale : 'automatic';
  } catch (error) {
    console.warn('[locale] sync after sign-in skipped:', error);
    return null;
  }
}

/** Saves the choice on the profile, then mirrors it in the cookie. */
export async function changeLocalePreference(
  supabase: SupabaseClient,
  choice: LocaleChoice,
  browserLanguages: readonly string[],
): Promise<boolean> {
  const preferredLocale = choice === 'automatic' ? null : choice;
  const saved = await saveOwnUserLocale(supabase, {
    preferredLocale,
    lastResolvedLocale: resolveLocale(browserLanguages),
  });
  if (saved) {
    applyCookie(preferredLocale);
  }
  return saved;
}
