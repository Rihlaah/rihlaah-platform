import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { unplacedReasonSentence } from './unplaced-reasons';

import type { UnassignedReason } from './types';

/**
 * Replaces an accommodation's stored unplaced reasons after an automatic run
 * (card #468): the old reasons go, the new Dutch sentences come in.
 *
 * Primary path: one backend RPC `rpc_replace_unassigned_pilgrim_reasons`
 * (delete + insert in one transaction). Until that RPC is deployed
 * (PostgREST answers PGRST202 "function not found") the store falls back to a
 * delete followed by an insert.
 */

const REPLACE_REASONS_RPC = 'rpc_replace_unassigned_pilgrim_reasons';
const FUNCTION_NOT_FOUND_CODE = 'PGRST202';

export interface StoredUnplacedReason {
  pilgrim_id: string;
  reason: string;
}

export function toStoredUnplacedReasons(reasons: UnassignedReason[]): StoredUnplacedReason[] {
  return reasons.map((reason) => ({
    pilgrim_id: reason.pilgrim_id,
    reason: unplacedReasonSentence(reason),
  }));
}

async function replaceViaRpc(
  accommodationId: string,
  reasons: StoredUnplacedReason[],
): Promise<{ code?: string; message: string } | null> {
  const { error } = await getSupabaseAdmin().rpc(REPLACE_REASONS_RPC, {
    p_accommodation_id: accommodationId,
    p_reasons: reasons,
  });
  return error ?? null;
}

async function replaceViaDeleteAndInsert(
  accommodationId: string,
  reasons: StoredUnplacedReason[],
): Promise<void> {
  const supabase = getSupabaseAdmin();
  const table = supabase.from('unassigned_pilgrim_reasons');
  const { error: deleteError } = await table.delete().eq('accommodation_id', accommodationId);
  if (deleteError) {
    throw new Error(`Clear Unplaced Reasons Error: ${deleteError.message}`);
  }
  if (reasons.length === 0) {
    return;
  }
  const rows = reasons.map((reason) => ({ ...reason, accommodation_id: accommodationId }));
  const { error } = await supabase.from('unassigned_pilgrim_reasons').insert(rows);
  if (error) {
    throw new Error(`Save Unplaced Reasons Error: ${error.message}`);
  }
}

export async function replaceUnplacedReasons(
  accommodationId: string,
  reasons: UnassignedReason[],
): Promise<void> {
  const storedReasons = toStoredUnplacedReasons(reasons);
  const rpcError = await replaceViaRpc(accommodationId, storedReasons);
  if (!rpcError) {
    return;
  }
  if (rpcError.code !== FUNCTION_NOT_FOUND_CODE) {
    throw new Error(`Replace Unplaced Reasons Error: ${rpcError.message}`);
  }
  await replaceViaDeleteAndInsert(accommodationId, storedReasons);
}
