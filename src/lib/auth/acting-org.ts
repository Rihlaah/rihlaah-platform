import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * The org the caller's admin grant covers in THIS auth session (card #281).
 * Needs the USER's session client — the RPC keys on `auth.uid()` + the JWT
 * session id; no client or any RPC error counts as "no grant". Kept free of
 * server-only imports so the middleware can use it too.
 */
export async function fetchActingOrgId(userClient: SupabaseClient | null): Promise<string | null> {
  if (!userClient) {
    return null;
  }
  const { data, error } = await userClient.rpc('current_acting_org_id');
  if (error || typeof data !== 'string' || data.length === 0) {
    return null;
  }
  return data;
}
