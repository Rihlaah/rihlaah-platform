import { getSupabaseAdmin } from '@/lib/supabase/admin';

interface TripInfo {
  trip_code: string;
}

export async function fetchTripForBooking(
  tripId: string,
  organizationId: string,
): Promise<TripInfo | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('trips')
    .select('trip_code')
    .eq('id', tripId)
    .eq('organization_id', organizationId)
    .single();

  if (error || !data) {
    console.error('[booking/create] Trip not found:', error);
    return null;
  }
  return data as TripInfo;
}
