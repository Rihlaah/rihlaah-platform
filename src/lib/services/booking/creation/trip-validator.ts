import { getSupabaseAdmin } from '@/lib/supabase/admin';

interface TripInfo {
  trip_code: string;
  start_date: string | null;
  type?: string | null;
}

export async function fetchTripForBooking(
  tripId: string,
  organizationId: string,
): Promise<TripInfo | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('trips')
    .select('trip_code, start_date, type')
    .eq('id', tripId)
    .eq('organization_id', organizationId)
    .single();

  if (error || !data) {
    return null;
  }
  return data as TripInfo;
}
