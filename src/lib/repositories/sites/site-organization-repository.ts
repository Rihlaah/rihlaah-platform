import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { rowOrThrow } from './site-read-result';

// Card #756: the public profile of the site's organization (GET /config).
// organizations has no website column; selecting one fails the whole query.

export interface SiteOrganizationProfileRow {
  company_name: string | null;
  slug: string | null;
  default_locale: string | null;
  email: string | null;
  phone: string | null;
  hajj_enabled: boolean | null;
}

const PROFILE_COLUMNS = 'company_name, slug, default_locale, email, phone, hajj_enabled';

export async function findOrganizationProfile(
  organizationId: string,
): Promise<SiteOrganizationProfileRow | null> {
  const result = await getSupabaseAdmin()
    .from('organizations')
    .select(PROFILE_COLUMNS)
    .eq('id', organizationId)
    .maybeSingle();
  return rowOrThrow<SiteOrganizationProfileRow>(result, 'organization profile');
}

// Card #757: where a site form message goes (POST /messages).
export interface SiteOrganizationMailTargetRow {
  company_name: string | null;
  contact_email: string | null;
  email: string | null;
}

export async function findOrganizationMailTarget(
  organizationId: string,
): Promise<SiteOrganizationMailTargetRow | null> {
  const result = await getSupabaseAdmin()
    .from('organizations')
    .select('company_name, contact_email, email')
    .eq('id', organizationId)
    .maybeSingle();
  return rowOrThrow<SiteOrganizationMailTargetRow>(result, 'organization mail target');
}
