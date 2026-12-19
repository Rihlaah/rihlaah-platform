import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { rowsOrThrow } from './site-read-result';

// The complete-profile page of an organization's own website (public.sites.complete_profile_url;
// service role only). Only a website that is active and in API mode counts: a disabled website, or
// one that went back to reverse proxy, shows no page of its own.

interface SiteCompleteProfileRow {
  complete_profile_url: string | null;
}

export async function findSiteCompleteProfileUrl(organizationId: string): Promise<string | null> {
  const result = await getSupabaseAdmin()
    .from('sites')
    .select('complete_profile_url')
    .eq('organization_id', organizationId)
    .eq('status', 'active')
    .eq('integration_mode', 'api');
  const rows = rowsOrThrow<SiteCompleteProfileRow>(result, 'complete-profile page of the site');
  return rows.find((row) => row.complete_profile_url)?.complete_profile_url ?? null;
}
