import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { DiscountCode, DiscountCodeTrip } from '@/lib/types';

export interface DiscountCodeWithTrips extends DiscountCode {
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

// Card #297 (#437): the booking create route resolves the code the page
// applied by its id, always scoped to the booking's organization.
export async function fetchDiscountCodeById(
  discountCodeId: string,
  organizationId: string,
): Promise<DiscountCodeWithTrips | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('discount_codes')
    .select('*, discount_code_trips (trip_id)')
    .eq('id', discountCodeId)
    .eq('organization_id', organizationId)
    .maybeSingle();

  if (error) {
    throw new Error(`discount code lookup failed: ${error.message}`);
  }
  return (data as DiscountCodeWithTrips | null) ?? null;
}
