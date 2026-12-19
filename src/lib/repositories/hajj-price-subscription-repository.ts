import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

// Card #763: who wants an e-mail when the Hajj prices of a season are known.

const UNIQUE_VIOLATION = '23505';

/** True when the address is new for this season; false when it was already known. Throws on a failed write. */
export async function addHajjPriceSubscription(input: {
  organizationId: string;
  seasonId: string;
  email: string;
}): Promise<boolean> {
  const { error } = await getSupabaseAdmin().from('hajj_price_subscriptions').insert({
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
