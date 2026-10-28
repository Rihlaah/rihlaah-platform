import { getSupabaseAdmin } from '@/lib/supabase/admin';

// Every traveller of a booking has a booking_pilgrims row, including the ones
// without a room place (bedless children, babies). bookings.pilgrims_count
// only counts room places, so the result pages count the rows instead
// (card #451). Falls back to pilgrims_count when the count is unavailable.
export async function fetchTravelerCount(bookingId: string, fallback: number): Promise<number> {
  const { count, error } = await getSupabaseAdmin()
    .from('booking_pilgrims')
    .select('id', { count: 'exact', head: true })
    .eq('booking_id', bookingId);
  if (error || !count) {
    return fallback;
  }
  return count;
}
