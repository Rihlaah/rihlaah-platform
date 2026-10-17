import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

interface OrgFaviconRow {
  favicon_url?: string | null;
}

// Single-column, fail-open query, kept apart from every other
// organization_booking_settings select (same pattern as fetchCheckoutTemplate
// and fetchOrgAnalyticsConfig): an environment where the favicon_url
// migration has not landed yet, or an org without a settings row, keeps
// serving its pages with the platform's default icon instead of erroring.
export async function fetchOrgFavicon(organizationId: string): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('organization_booking_settings')
    .select('favicon_url')
    .eq('organization_id', organizationId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return (data as OrgFaviconRow).favicon_url ?? null;
}
