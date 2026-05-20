import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { DiscountCode, DiscountCodeTrip } from '@/lib/types';

interface DiscountCodeWithTrips extends DiscountCode {
  discount_code_trips: DiscountCodeTrip[] | null;
}

export async function fetchDiscountCode(
  code: string,
  organizationId: string,
): Promise<DiscountCodeWithTrips | null> {
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from('discount_codes')
    .select('*, discount_code_trips (trip_id)')
    .eq('organization_id', organizationId)
    .ilike('code', code)
    .single();

  if (error || !data) {
    return null;
  }
  return data as DiscountCodeWithTrips;
}
