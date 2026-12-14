import 'server-only';

import { type EnabledLocale, toEnabledLocale } from '@/lib/i18n/locale-registry';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { findOrganizationDefaultLocale } from './organization-locale-repository';

// Card #703 (CONTRACT section 3): the language of an e-mail to one recipient.
// The RPC resolves preferred -> last resolved -> organisation default -> 'en';
// a supported but not enabled code becomes English here.
//
// A mail is never dropped because of the language lookup: when the RPC fails
// the mail goes out in the organisation default when that can be read, else in
// Dutch (the language of every recipient before the card), and the error is
// logged.

export interface RecipientLocaleQuery {
  organizationId: string | null;
  authUserId?: string | null;
  email?: string | null;
}

/** The language of every recipient before the card; used when nothing else is known. */
const LOOKUP_FAILED_LOCALE: EnabledLocale = 'nl';

async function readOrganizationDefault(organizationId: string | null): Promise<string | null> {
  if (!organizationId) {
    return null;
  }
  try {
    return await findOrganizationDefaultLocale(organizationId);
  } catch {
    return null;
  }
}

async function localeAfterFailedLookup(organizationId: string | null): Promise<EnabledLocale> {
  const organizationDefault = await readOrganizationDefault(organizationId);
  return organizationDefault ? toEnabledLocale(organizationDefault) : LOOKUP_FAILED_LOCALE;
}

async function callResolveRpc(query: RecipientLocaleQuery) {
  return getSupabaseAdmin().rpc('resolve_recipient_locale', {
    p_organization_id: query.organizationId,
    p_auth_user_id: query.authUserId ?? null,
    p_email: query.email ?? null,
  });
}

export async function resolveRecipientLocale(query: RecipientLocaleQuery): Promise<EnabledLocale> {
  try {
    const { data, error } = await callResolveRpc(query);
    if (!error) {
      return toEnabledLocale(data);
    }
    console.error('[recipient-locale] resolve_recipient_locale failed:', error.code);
  } catch (error) {
    console.error('[recipient-locale] resolve_recipient_locale threw:', error);
  }
  return localeAfterFailedLookup(query.organizationId);
}
