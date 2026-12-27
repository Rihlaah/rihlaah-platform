import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { SupabaseClient } from '@supabase/supabase-js';

// Card #763: who wants an e-mail when the Hajj prices of a season are known.

const UNIQUE_VIOLATION = '23505';
const PRICE_SUBSCRIPTIONS = 'hajj_price_subscriptions';
const CLAIM_RPC = 'rpc_claim_hajj_price_subscriptions';

/** True when the address is new for this season; false when it was already known. Throws on a failed write. */
export async function addHajjPriceSubscription(input: {
  organizationId: string;
  seasonId: string;
  email: string;
}): Promise<boolean> {
  const { error } = await getSupabaseAdmin().from(PRICE_SUBSCRIPTIONS).insert({
    organization_id: input.organizationId,
    season_id: input.seasonId,
    email: input.email,
  });
  if (!error) {
    return true;
  }
  if (error.code === UNIQUE_VIOLATION) {
    return false;
  }
  console.error('[hajj] price subscription write failed', error);
  throw new Error('hajj price subscription write failed');
}

export interface HajjPriceSubscriber {
  id: string;
  email: string;
}

/** How many people wait for the prices (card #764), read as the signed-in organiser. */
export async function countWaitingForHajjPrices(
  client: SupabaseClient,
  seasonId: string,
): Promise<number> {
  const { count, error } = await client
    .from(PRICE_SUBSCRIPTIONS)
    .select('id', { count: 'exact', head: true })
    .eq('season_id', seasonId)
    .is('notified_at', null);
  if (error) {
    throw new Error(`Counting the Hajj price subscriptions failed: ${error.message}`);
  }
  return count ?? 0;
}

/** Marks waiting addresses as mailed and returns them; two runs never get the same one. */
export async function claimHajjPriceSubscribers(
  seasonId: string,
  limit: number,
): Promise<HajjPriceSubscriber[]> {
  const { data, error } = await getSupabaseAdmin().rpc(CLAIM_RPC, {
    p_season_id: seasonId,
    p_limit: limit,
  });
  if (error) {
    throw new Error(`Claiming the Hajj price subscriptions failed: ${error.message}`);
  }
  return data as HajjPriceSubscriber[];
}

/** Lets addresses wait again after their mail failed. */
export async function releaseHajjPriceSubscribers(ids: string[]): Promise<void> {
  if (!ids.length) {
    return;
  }
  const { error } = await getSupabaseAdmin()
    .from(PRICE_SUBSCRIPTIONS)
    .update({ notified_at: null })
    .in('id', ids);
  if (error) {
    throw new Error(`Releasing Hajj price subscriptions failed: ${error.message}`);
  }
}
