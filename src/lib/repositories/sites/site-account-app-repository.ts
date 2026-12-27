import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { Lookup } from './site-api-key-repository';

// Card #819: the company's own app, for the account pages on its website. client_apps is
// readable by the service role only. The company comes from the site key, never from the request.

export interface SiteAccountAppRow {
  id: string;
  status: string;
  android_store_url: string | null;
  ios_store_url: string | null;
  link_scheme: string | null;
  /** The client's own hostname of our API; null when it has none. */
  api_host: string | null;
  /** The app's privacy statement; the Hajj page uses it for a season without one (card #838). */
  privacy_url: string | null;
}

const APP_COLUMNS =
  'id, status, android_store_url, ios_store_url, link_scheme, api_host, privacy_url';

async function findAppIdOfOrganization(organizationId: string): Promise<Lookup<string>> {
  const { data, error } = await getSupabaseAdmin()
    .from('organizations')
    .select('client_app_id')
    .eq('id', organizationId)
    .maybeSingle();
  if (error) {
    console.error('[site-account-app-repository] organization lookup failed', error);
    return { status: 'error' };
  }
  const appId = (data as { client_app_id?: string | null } | null)?.client_app_id;
  return appId ? { status: 'found', row: appId } : { status: 'missing' };
}

async function findApp(appId: string): Promise<Lookup<SiteAccountAppRow>> {
  const { data, error } = await getSupabaseAdmin()
    .from('client_apps')
    .select(APP_COLUMNS)
    .eq('id', appId)
    .maybeSingle();
  if (error) {
    console.error('[site-account-app-repository] app lookup failed', error);
    return { status: 'error' };
  }
  return data ? { status: 'found', row: data as SiteAccountAppRow } : { status: 'missing' };
}

export async function findClientAppOfOrganization(
  organizationId: string,
): Promise<Lookup<SiteAccountAppRow>> {
  const appId = await findAppIdOfOrganization(organizationId);
  return appId.status === 'found' ? findApp(appId.row) : appId;
}
