import { getSupabaseAdmin } from '@/lib/supabase/admin';

/**
 * Trip deletion (card #506): a trip with ANY booking (cancelled included) is
 * never deleted — the FK `bookings.trip_id ON DELETE RESTRICT` (backend)
 * would refuse it anyway. The organizer cancels or moves them first.
 */

const FOREIGN_KEY_VIOLATION = '23503';

export type TripDeleteOutcome = { deleted: true } | { deleted: false; bookingCount: number };

export async function countTripBookings(tripId: string): Promise<number> {
  const { count, error } = await getSupabaseAdmin()
    .from('bookings')
    .select('id', { count: 'exact', head: true })
    .eq('trip_id', tripId);
  if (error) {
    throw new Error(`Count Trip Bookings Error: ${error.message}`);
  }
  return count ?? 0;
}

/** Returns false when the FK refused the delete (a booking appeared meanwhile). */
async function deleteTripRow(tripId: string): Promise<boolean> {
  const { error } = await getSupabaseAdmin().from('trips').delete().eq('id', tripId);
  if (error?.code === FOREIGN_KEY_VIOLATION) {
    return false;
  }
  if (error) {
    throw new Error(`Delete Trip Error: ${error.message}`);
  }
  return true;
}

/** Call only after `assertTripOwnership(tripId)`. */
export async function deleteTripWithoutBookings(tripId: string): Promise<TripDeleteOutcome> {
  const bookingCount = await countTripBookings(tripId);
  if (bookingCount > 0) {
    return { deleted: false, bookingCount };
  }
  if (!(await deleteTripRow(tripId))) {
    return { deleted: false, bookingCount: Math.max(await countTripBookings(tripId), 1) };
  }
  return { deleted: true };
}
