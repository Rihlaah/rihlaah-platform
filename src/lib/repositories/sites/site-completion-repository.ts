import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { rowOrThrow } from './site-read-result';

export interface SiteCompletionLinkRow {
  expires_at: string | null;
  used_at: string | null;
}

interface JoinedLinkRow extends SiteCompletionLinkRow {
  bookings: { organization_id: string };
}

/** The completion link, only when its booking belongs to the organization; else null. */
export async function findCompletionLinkOfOrganization(input: {
  token: string;
  organizationId: string;
}): Promise<SiteCompletionLinkRow | null> {
  const result = await getSupabaseAdmin()
    .from('booking_completion_tokens')
    .select('expires_at, used_at, bookings!inner(organization_id)')
    .eq('token', input.token)
    .maybeSingle();
  const row = rowOrThrow<JoinedLinkRow>(result, 'completion link');
  return row?.bookings.organization_id === input.organizationId ? row : null;
}
