import type { SupabaseClient } from '@supabase/supabase-js';

// Card #703 (CONTRACT section 3): the signed-in login's own language row
// (public.user_locales, keyed by auth user; RLS: own row only) and its writer
// RPC set_my_locale. Called with the caller's own session client.

export interface UserLocale {
  /** An explicit choice; null = automatic (the browser language). */
  preferredLocale: string | null;
  lastResolvedLocale: string | null;
}

interface UserLocaleRow {
  preferred_locale: string | null;
  last_resolved_locale: string | null;
}

/** The caller's row, null when it has none yet. Throws when the read fails. */
export async function fetchOwnUserLocale(supabase: SupabaseClient): Promise<UserLocale | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) {
    return null;
  }
  const { data, error } = await supabase
    .from('user_locales')
    .select('preferred_locale, last_resolved_locale')
    .eq('auth_user_id', session.user.id)
    .maybeSingle<UserLocaleRow>();
  if (error) {
    throw new Error(`user_locales read failed: ${error.code}`);
  }
  return data
    ? { preferredLocale: data.preferred_locale, lastResolvedLocale: data.last_resolved_locale }
    : null;
}

/** Upserts the caller's row with both values. False when the RPC refuses. */
export async function saveOwnUserLocale(
  supabase: SupabaseClient,
  locale: UserLocale,
): Promise<boolean> {
  const { error } = await supabase.rpc('set_my_locale', {
    p_preferred_locale: locale.preferredLocale,
    p_last_resolved_locale: locale.lastResolvedLocale,
  });
  if (error) {
    console.error('[user-locale] set_my_locale failed:', error.code);
    return false;
  }
  return true;
}

/**
 * Service role only (RLS lets a user write nothing for someone else): keeps the
 * language a visitor saw as the login's last resolved language and leaves the
 * stored preference alone. Throws when the write fails.
 */
export async function saveLastResolvedLocale(
  admin: SupabaseClient,
  authUserId: string,
  lastResolvedLocale: string,
): Promise<void> {
  const { error } = await admin.from('user_locales').upsert(
    {
      auth_user_id: authUserId,
      last_resolved_locale: lastResolvedLocale,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'auth_user_id' },
  );
  if (error) {
    throw new Error(`user_locales write failed: ${error.code}`);
  }
}
