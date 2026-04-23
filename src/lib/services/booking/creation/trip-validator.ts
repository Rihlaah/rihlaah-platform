import { getSupabaseAdmin } from '@/lib/supabase/admin';

interface TripInfo {
  reiscode: string;
}

export async function fetchTripForBooking(
  tripId: string,
  organisationId: string,
): Promise<TripInfo | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('trips')
    .select('reiscode')
    .eq('id', tripId)
    .eq('organisatie_id', organisationId)
    .single();

  if (error || !data) {
    console.error('[booking/create] Trip not found:', error);
    return null;
  }
  return data as TripInfo;
}
