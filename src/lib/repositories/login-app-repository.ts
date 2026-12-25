import { isAccountPagesUrl } from '@/lib/helpers/account-pages-url';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { AppOfLogin } from '@/lib/types/app-of-login';

// Card #819: the app of a LOGIN and where its account pages are. The one rule for every server
// that builds an account link (SQL login_account_pages, service role only).

interface LoginAccountPagesRow {
  app_id: string;
  app_name: string;
  account_pages_url: string | null;
  android_store_url: string | null;
  ios_store_url: string | null;
  link_scheme: string | null;
  api_host: string | null;
}

function usableUrl(url: string | null): string | null {
  return url && isAccountPagesUrl(url) ? url : null;
}

/** Throws when it cannot be read: a guess would send an app login to the Rihlaah pages. */
export async function findAppOfLogin(authUserId: string): Promise<AppOfLogin> {
  const { data, error } = await getSupabaseAdmin().rpc('login_account_pages', {
    p_auth_user_id: authUserId,
  });
  const row = data as LoginAccountPagesRow | null;
  if (error || !row?.app_id) {
    throw new Error(`login_account_pages failed: ${error?.code ?? 'no row'}`);
  }
  return {
    appId: row.app_id,
    appName: row.app_name,
    accountPagesUrl: usableUrl(row.account_pages_url),
    androidStoreUrl: row.android_store_url,
    iosStoreUrl: row.ios_store_url,
    linkScheme: row.link_scheme,
    apiHost: row.api_host,
  };
}
