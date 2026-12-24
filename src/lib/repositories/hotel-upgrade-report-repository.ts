import { getSupabaseAdmin } from '@/lib/supabase/admin';

/**
 * Card #803: bookings with hotel upgrades that are not assigned to a pilgrim yet. The organizer is
 * warned about them before an automatic run, because an unassigned upgrade leaves the whole
 * booking in the standard hotel.
 */

export interface UnassignedHotelUpgradeBooking {
  bookingId: string;
  bookingNumber: string;
  /** The upgrade hotel the unassigned extras point at. */
  accommodationId: string;
  unassignedCount: number;
}

interface ReportRow {
  booking_id: string;
  booking_number: string;
  accommodation_id: string;
  unassigned_count: number;
}

const MISSING_FUNCTION_CODES = ['PGRST202', '42883'];

/** Server only; the caller checks the organizer's access to the trip first. */
export async function fetchBookingsWithUnassignedHotelUpgrades(
  tripId: string,
): Promise<UnassignedHotelUpgradeBooking[]> {
  const { data, error } = await getSupabaseAdmin().rpc('trip_unassigned_hotel_upgrades', {
    p_trip_id: tripId,
  });
  if (error && MISSING_FUNCTION_CODES.includes(error.code)) {
    return [];
  }
  if (error) {
    throw new Error(`Fetch Unassigned Hotel Upgrades Error: ${error.message}`);
  }
  return ((data ?? []) as ReportRow[]).map((row) => ({
    bookingId: row.booking_id,
    bookingNumber: row.booking_number,
    accommodationId: row.accommodation_id,
    unassignedCount: row.unassigned_count,
  }));
}

/** The last name of each booking's main booker, to recognise the booking; empty when unreadable. */
export async function fetchMainBookerLastNames(bookingIds: string[]): Promise<Map<string, string>> {
  if (bookingIds.length === 0) {
    return new Map();
  }
  const { data, error } = await getSupabaseAdmin()
    .from('booking_pilgrims')
    .select('booking_id, last_name')
    .in('booking_id', bookingIds)
    .eq('type', 'main');
  if (error) {
    console.error('[hotel-upgrade-report] could not read the main bookers', error);
    return new Map();
  }
  const rows = (data ?? []) as Array<{ booking_id: string; last_name: string | null }>;
  return new Map(rows.flatMap((row) => (row.last_name ? [[row.booking_id, row.last_name]] : [])));
}
