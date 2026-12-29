import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { rowsOrThrow } from './site-read-result';

// Card #756: which modes the websites of an organization run in (public.sites is readable by the
// service role only). Only the two columns the public-pages rule needs: never the site name, its
// URLs or anything about its keys.

export interface SiteModeRow {
  integration_mode: string;
  status: string;
}

const SITE_MODE_COLUMNS = 'integration_mode, status';

export async function listSiteModesOfOrganization(organizationId: string): Promise<SiteModeRow[]> {
  const result = await getSupabaseAdmin()
    .from('sites')
    .select(SITE_MODE_COLUMNS)
    .eq('organization_id', organizationId);
  return rowsOrThrow<SiteModeRow>(result, 'site modes of the organization');
}
