import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { LinkedBooking } from './booking-links';

/** Card #867: the linked bookings of a trip, read with the service key after an access check. */

interface BookingLinkRow {
  group_id: string;
  bookings: { booking_number: string; booking_pilgrims: { pilgrim_id: string | null }[] };
}

/** The platform may be deployed before the backend has the table. */
const MISSING_TABLE_CODES = new Set(['PGRST205', '42P01']);

const LINK_COLUMNS = `booking_id, group_id,
   bookings!inner(booking_number, booking_pilgrims(pilgrim_id))`;

function toLinkedBooking({ group_id, bookings }: BookingLinkRow): LinkedBooking {
  return {
    groupId: group_id,
    bookingNumber: bookings.booking_number,
    pilgrimIds: bookings.booking_pilgrims.flatMap(({ pilgrim_id }) =>
      pilgrim_id ? [pilgrim_id] : [],
    ),
  };
}

export async function fetchLinkedBookings(tripId: string): Promise<LinkedBooking[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_room_links')
    .select(LINK_COLUMNS)
    .eq('trip_id', tripId);

  if (!error) {
    return ((data ?? []) as unknown as BookingLinkRow[]).map(toLinkedBooking);
  }
  if (MISSING_TABLE_CODES.has(error.code)) {
    return [];
  }
  console.error('[booking-links] could not read the linked bookings', error.code);
  throw new Error('Fetch Booking Links Error');
}
