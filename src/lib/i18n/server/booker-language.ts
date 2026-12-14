import 'server-only';

import { resolveRequestLanguage } from '@/lib/i18n/server/request-app-locale';
import { saveLastResolvedLocale } from '@/lib/repositories/locale/user-locale-repository';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

// Card #703: a visitor who books without signing in has no login yet. The login
// comes when the booker completes the profile (a secret link), and from then on
// e-mails and pushes use the language stored on it. This keeps the language of
// that request as the login's last resolved language, never as its preference.
//
// A custom template page is Dutch because the organisation forces it, so it
// says nothing about the booker and nothing is kept. Best effort: a failure is
// logged and never stops the booking.

/** `authUserId` is the booker's login; null (no login yet) keeps nothing. */
export async function rememberBookerLanguage(authUserId: string | null): Promise<void> {
  if (!authUserId) {
    return;
  }
  try {
    const { locale, forceDutch } = await resolveRequestLanguage();
    if (forceDutch) {
      return;
    }
    await saveLastResolvedLocale(getSupabaseAdmin(), authUserId, locale);
  } catch (error) {
    console.warn('[locale] booker language not kept:', error);
  }
}
