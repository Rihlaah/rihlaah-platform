import type { SupabaseClient } from '@supabase/supabase-js';

interface TripBooking {
  booking_number: string | null;
  booking_status: string | null;
  created_at: string | null;
}

interface BookingPilgrimWithBooking {
  booking: TripBooking | null;
}

function isCancelled(booking: TripBooking): boolean {
  return booking.booking_status === 'cancelled';
}

function compareNewestFirst(left: TripBooking, right: TripBooking): number {
  return (right.created_at ?? '').localeCompare(left.created_at ?? '');
}

/** Picks the newest booking that is not cancelled, else the newest booking. */
function pickBookingNumber(bookings: TripBooking[]): string | null {
  const numbered = bookings.filter((booking) => booking.booking_number).sort(compareNewestFirst);
  const preferred = numbered.find((booking) => !isCancelled(booking)) ?? numbered[0];
  return preferred?.booking_number ?? null;
}

/**
 * The booking number a pilgrim booked a trip under, read from
 * booking_pilgrims. trip_pilgrims.booking_number links a pilgrim's trip row
 * to their co-bookers (card #561), so every trip_pilgrims insert stores it.
 * Returns null when the pilgrim has no booking on the trip or the lookup
 * fails: linking a pilgrim must not fail on this.
 */
export async function findTripBookingNumber(
  client: SupabaseClient,
  tripId: string,
  pilgrimId: string,
): Promise<string | null> {
  const { data, error } = await client
    .from('booking_pilgrims')
    .select('booking:bookings!inner(booking_number, booking_status, created_at)')
    .eq('pilgrim_id', pilgrimId)
    .eq('booking.trip_id', tripId);

  if (error || !data) {
    return null;
  }

  const rows = data as unknown as BookingPilgrimWithBooking[];
  return pickBookingNumber(rows.flatMap((row) => (row.booking ? [row.booking] : [])));
}
