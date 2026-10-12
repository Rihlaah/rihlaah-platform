import 'server-only';

// eslint-disable-next-line no-restricted-imports -- anon client acting with the caller's bearer token
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Anon-key client that sends the caller's access token on every request, so
 * RPCs and RLS run as the caller (e.g. `current_acting_org_id`, card #281).
 */
export function createBearerUserClient(accessToken: string): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { global: { headers: { Authorization: `Bearer ${accessToken}` } } },
  );
}
