import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { CHAOS_LOOKUP_TIMEOUT_MS, withTimeoutOrFallback } from './chaos-timing';

// Awaited with a 500 ms cap; every error is ignored.
export async function recordChaosHit(faultId: string): Promise<void> {
  try {
    const call = getSupabaseAdmin().rpc('fn_chaos_record_hit', { p_id: faultId });
    await withTimeoutOrFallback(call, CHAOS_LOOKUP_TIMEOUT_MS, undefined);
  } catch {
    // fail open
  }
}
