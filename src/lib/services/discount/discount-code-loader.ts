import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { DiscountCode, DiscountCodeTrip } from '@/lib/types';

interface DiscountCodeWithTrips extends DiscountCode {
  discount_code_trips: DiscountCodeTrip[] | null;
}

export async function fetchDiscountCode(
  code: string,
  organisatieId: string,
): Promise<DiscountCodeWithTrips | null> {
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from('discount_codes')
    .select('*, discount_code_trips (trip_id)')
    .eq('organisatie_id', organisatieId)
    .ilike('code', code)
    .single();

  if (error || !data) {
    return null;
  }
  return data as DiscountCodeWithTrips;
}
