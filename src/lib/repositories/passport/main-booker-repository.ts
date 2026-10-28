import { getSupabaseAdmin } from '@/lib/supabase/admin';

interface BookingRow {
  id: string;
  trip_id: string | null;
  created_at: string;
}

function normalizeEmail(email: string | null | undefined): string | null {
  const trimmed = (email ?? '').trim();
  return trimmed.length > 0 ? trimmed : null;
}

async function fetchBookingIdsForPilgrim(pilgrimId: string): Promise<string[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_pilgrims')
    .select('booking_id')
    .eq('pilgrim_id', pilgrimId);

  if (error) {
    throw new Error(`Failed to load bookings for pilgrim: ${error.message}`);
  }
  return ((data ?? []) as { booking_id: string | null }[])
    .map((row) => row.booking_id)
    .filter((bookingId): bookingId is string => Boolean(bookingId));
}

async function fetchBookings(bookingIds: string[]): Promise<BookingRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('bookings')
    .select('id, trip_id, created_at')
    .in('id', bookingIds)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Failed to load bookings: ${error.message}`);
  }
  return (data ?? []) as BookingRow[];
}

function pickBooking(bookings: BookingRow[], tripId?: string | null): BookingRow | null {
  if (bookings.length === 0) {
    return null;
  }
  const matching = tripId ? bookings.find((booking) => booking.trip_id === tripId) : undefined;
  return matching ?? bookings[0] ?? null;
}

async function fetchMainBookerEmail(bookingId: string): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_pilgrims')
    .select('email')
    .eq('booking_id', bookingId)
    .eq('type', 'main')
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load the main booker: ${error.message}`);
  }
  return normalizeEmail((data as { email: string | null } | null)?.email);
}

export async function findMainBookerEmailForPilgrim(input: {
  pilgrimId: string;
  tripId?: string | null;
}): Promise<string | null> {
  const bookingIds = await fetchBookingIdsForPilgrim(input.pilgrimId);
  if (bookingIds.length === 0) {
    return null;
  }
  const booking = pickBooking(await fetchBookings(bookingIds), input.tripId);
  return booking ? fetchMainBookerEmail(booking.id) : null;
}
