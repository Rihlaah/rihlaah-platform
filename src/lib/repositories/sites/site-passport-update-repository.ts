import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { rowOrThrow, rowsOrThrow } from './site-read-result';

// Card #838: what decides where a passport-update mail links to. Service role only, like the
// complete-profile page next to it (site-complete-profile-repository.ts).

interface SitePassportUpdateRow {
  passport_update_url: string | null;
}

/** The company's own app while it is active; null for no app, a draft and a disabled app. */
export async function findActiveAppIdOfOrganization(
  organizationId: string,
): Promise<string | null> {
  const result = await getSupabaseAdmin().rpc('organization_active_app_id', {
    p_organization_id: organizationId,
  });
  return rowOrThrow<string>(result, 'active app of the organization');
}

/** The passport page of the company's website; only an active website in API mode counts. */
export async function findSitePassportUpdateUrl(organizationId: string): Promise<string | null> {
  const result = await getSupabaseAdmin()
    .from('sites')
    .select('passport_update_url')
    .eq('organization_id', organizationId)
    .eq('status', 'active')
    .eq('integration_mode', 'api');
  const rows = rowsOrThrow<SitePassportUpdateRow>(result, 'passport-update page of the site');
  return rows.find((row) => row.passport_update_url)?.passport_update_url ?? null;
}
