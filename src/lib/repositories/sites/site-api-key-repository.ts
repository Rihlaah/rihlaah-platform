import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

// Card #756: the rows a site key is checked against (rihlaah-backend creates
// public.sites and public.site_api_keys; service role only). Every read names
// its columns, and a failed read is reported as 'error', never as "no key":
// a database fault must not look like a wrong key to the caller.

export interface SiteApiKeyRow {
  id: string;
  site_id: string;
  organization_id: string;
  revoked_at: string | null;
  last_used_at: string | null;
}

export interface SiteRow {
  id: string;
  organization_id: string;
  name: string;
  integration_mode: string;
  base_urls: string[] | null;
  status: string;
}

export interface SiteOrganizationRow {
  id: string;
  status: string | null;
  default_locale: string | null;
}

export type Lookup<Row> =
  { status: 'found'; row: Row } | { status: 'missing' } | { status: 'error' };

const SITE_API_KEY_COLUMNS = 'id, site_id, organization_id, revoked_at, last_used_at';
const SITE_COLUMNS = 'id, organization_id, name, integration_mode, base_urls, status';
const ORGANIZATION_COLUMNS = 'id, status, default_locale';

function toLookup<Row>(result: { data: unknown; error: unknown }, context: string): Lookup<Row> {
  if (result.error) {
    console.error(`[site-api-key-repository] ${context} failed`, result.error);
    return { status: 'error' };
  }
  return result.data ? { status: 'found', row: result.data as Row } : { status: 'missing' };
}

/** The key row whose sha256 hex matches; revoked keys are returned too (the caller decides). */
export async function findSiteApiKeyByHash(keyHash: string): Promise<Lookup<SiteApiKeyRow>> {
  const result = await getSupabaseAdmin()
    .from('site_api_keys')
    .select(SITE_API_KEY_COLUMNS)
    .eq('key_hash', keyHash)
    .maybeSingle();
  return toLookup<SiteApiKeyRow>(result, 'key lookup');
}

/** The site, only when it belongs to the organization the key row names. */
export async function findSiteOfOrganization(input: {
  siteId: string;
  organizationId: string;
}): Promise<Lookup<SiteRow>> {
  const result = await getSupabaseAdmin()
    .from('sites')
    .select(SITE_COLUMNS)
    .eq('id', input.siteId)
    .eq('organization_id', input.organizationId)
    .maybeSingle();
  return toLookup<SiteRow>(result, 'site lookup');
}

export async function findSiteOrganization(
  organizationId: string,
): Promise<Lookup<SiteOrganizationRow>> {
  const result = await getSupabaseAdmin()
    .from('organizations')
    .select(ORGANIZATION_COLUMNS)
    .eq('id', organizationId)
    .maybeSingle();
  return toLookup<SiteOrganizationRow>(result, 'organization lookup');
}

/**
 * Sets last_used_at unless another request already did so after `staleBefore`
 * (the condition is in the UPDATE, so concurrent requests write at most once).
 * Never throws: a failed write only logs.
 */
export async function touchSiteApiKey(input: {
  keyId: string;
  now: Date;
  staleBefore: Date;
}): Promise<void> {
  try {
    const { error } = await getSupabaseAdmin()
      .from('site_api_keys')
      .update({ last_used_at: input.now.toISOString() })
      .eq('id', input.keyId)
      .or(`last_used_at.is.null,last_used_at.lt.${input.staleBefore.toISOString()}`);
    if (error) {
      console.warn('[site-api-key-repository] last_used_at update failed', { code: error.code });
    }
  } catch (error) {
    console.warn('[site-api-key-repository] last_used_at update threw', {
      reason: error instanceof Error ? error.message : String(error),
    });
  }
}
