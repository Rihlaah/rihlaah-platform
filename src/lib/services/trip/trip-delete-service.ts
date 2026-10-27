import { getSupabaseAdmin } from '@/lib/supabase/admin';

/**
 * Trip deletion (card #506): a trip with bookings that are not cancelled is
 * never deleted — the organizer cancels or moves them first. The FK
 * `bookings.trip_id ON DELETE RESTRICT` (backend) is the safety net.
 */

const CANCELLED_BOOKING_STATUS = 'cancelled';

export type TripDeleteOutcome = { deleted: true } | { deleted: false; activeBookingCount: number };

export async function countActiveTripBookings(tripId: string): Promise<number> {
  const { count, error } = await getSupabaseAdmin()
    .from('bookings')
    .select('id', { count: 'exact', head: true })
    .eq('trip_id', tripId)
    .neq('booking_status', CANCELLED_BOOKING_STATUS);
  if (error) {
    throw new Error(`Count Trip Bookings Error: ${error.message}`);
  }
  return count ?? 0;
}

async function deleteTripRow(tripId: string): Promise<void> {
  const { error } = await getSupabaseAdmin().from('trips').delete().eq('id', tripId);
  if (error) {
    throw new Error(`Delete Trip Error: ${error.message}`);
  }
}

/** Call only after `assertTripOwnership(tripId)`. */
export async function deleteTripWithoutBookings(tripId: string): Promise<TripDeleteOutcome> {
  const activeBookingCount = await countActiveTripBookings(tripId);
  if (activeBookingCount > 0) {
    return { deleted: false, activeBookingCount };
  }
  await deleteTripRow(tripId);
  return { deleted: true };
}
