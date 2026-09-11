import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

/**
 * Cheap service-role reachability check for `/api/health/*` (card #156).
 * Reads a single `id` column, never full rows, so a health check can never
 * leak row data. Never throws — an unreachable DB is a `false`, not a crash.
 */
export async function isTableReachable(table: string): Promise<boolean> {
  try {
    const { error } = await getSupabaseAdmin().from(table).select('id').limit(1);
    return !error;
  } catch {
    return false;
  }
}
