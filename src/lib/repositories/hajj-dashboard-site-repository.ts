import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

// Card #769: what the "pakketgegevens doorgeven" link needs to know (service role only). Only a
// website that is active and in API mode has a page of its own.

const UNDEFINED_COLUMN = '42703';

interface SitePageRow {
  hajj_package_url: string | null;
}

/** The stored page templates; none while the backend has no column for them yet. */
export async function fetchHajjPackageSitePages(organizationId: string): Promise<string[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('sites')
    .select('hajj_package_url')
    .eq('organization_id', organizationId)
    .eq('status', 'active')
    .eq('integration_mode', 'api');
  if (error) {
    if (error.code === UNDEFINED_COLUMN) {
      return [];
    }
    throw new Error(`Reading the Hajj package page of the site failed: ${error.message}`);
  }
  const rows = (data ?? []) as SitePageRow[];
  return rows.flatMap((row) => (row.hajj_package_url ? [row.hajj_package_url] : []));
}

export async function fetchHajjOrganizationSlug(organizationId: string): Promise<string> {
  const { data, error } = await getSupabaseAdmin()
    .from('organizations')
    .select('slug')
    .eq('id', organizationId)
    .maybeSingle<{ slug: string | null }>();
  if (error || !data?.slug) {
    throw new Error(`Reading the organization slug failed: ${error?.message ?? 'not found'}`);
  }
  return data.slug;
}
