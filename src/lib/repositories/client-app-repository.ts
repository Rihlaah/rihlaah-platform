import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

/**
 * Card #817: the name of a company's own app, or null when its people use the
 * Rihlaah app. `client_apps` is for the service role only (it also holds store
 * and signing settings), so nothing but the name leaves this function.
 */
export async function fetchOrganizationAppName(organizationId: string): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('organizations')
    .select('client_app:client_apps!client_app_id(name)')
    .eq('id', organizationId)
    .maybeSingle();
  if (error) {
    throw new Error(`Failed to read the app of the organization: ${error.message}`);
  }
  const row = data as { client_app: { name: string } | null } | null;
  return row?.client_app?.name ?? null;
}
