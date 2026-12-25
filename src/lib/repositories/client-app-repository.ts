import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { readOrganizationAppDisabled } from './app-disabled-repository';

const ACTIVE = 'active';

/**
 * Card #817: the name of a company's own app, or null when its people use the
 * Rihlaah app. Card #819: that is every app that is not active, once the backend has that switch;
 * before it, the people of any own app have its logins. `client_apps` is for the service role only
 * (it also holds store and signing settings), so nothing but the name leaves this function.
 */
export async function fetchOrganizationAppName(organizationId: string): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('organizations')
    .select('client_app:client_apps!client_app_id(name, status)')
    .eq('id', organizationId)
    .maybeSingle();
  if (error) {
    throw new Error(`Failed to read the app of the organization: ${error.message}`);
  }
  const row = data as { client_app: { name: string; status: string } | null } | null;
  const app = row?.client_app;
  if (!app) {
    return null;
  }
  const inUse =
    app.status === ACTIVE || (await readOrganizationAppDisabled(organizationId)) === null;
  return inUse ? app.name : null;
}
