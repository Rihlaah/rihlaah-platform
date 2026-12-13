import 'server-only';

import { type EnabledLocale, FALLBACK_LOCALE, toEnabledLocale } from '@/lib/i18n/locale-registry';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

// Card #703 (CONTRACT section 3): the language of an e-mail to one recipient.
// The RPC resolves preferred -> last resolved -> organisation default -> 'en';
// a supported but not enabled code becomes English here.

export interface RecipientLocaleQuery {
  organizationId: string | null;
  authUserId?: string | null;
  email?: string | null;
}

export async function resolveRecipientLocale({
  organizationId,
  authUserId,
  email,
}: RecipientLocaleQuery): Promise<EnabledLocale> {
  const { data, error } = await getSupabaseAdmin().rpc('resolve_recipient_locale', {
    p_organization_id: organizationId,
    p_auth_user_id: authUserId ?? null,
    p_email: email ?? null,
  });
  if (error) {
    console.error('[recipient-locale] resolve_recipient_locale failed:', error.code);
    return FALLBACK_LOCALE;
  }
  return toEnabledLocale(data);
}
