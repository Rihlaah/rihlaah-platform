import { getSupabaseAdmin } from '@/lib/supabase/admin';

/** Card #866: the hotels of a trip in the order a run plans them. */

export interface TripRunHotelRow {
  accommodationId: string;
  hotelName: string;
  /** The hotel has room types: the same test as the "Automatisch indelen" button of its page. */
  hasAvailability: boolean;
}

interface AccommodationRow {
  id: string;
  hotel_name: string | null;
  city: string | null;
  check_in_date: string | null;
}

/** Sorts after every date: a hotel without a check-in date comes last. */
const NO_CHECK_IN = '9999-12-31';

function hotelNameOf({ hotel_name, city }: AccommodationRow): string {
  return hotel_name || city || '';
}

function compareByCheckIn(left: AccommodationRow, right: AccommodationRow): number {
  const byDate = (left.check_in_date ?? NO_CHECK_IN).localeCompare(
    right.check_in_date ?? NO_CHECK_IN,
  );
  return (
    byDate || hotelNameOf(left).localeCompare(hotelNameOf(right)) || left.id.localeCompare(right.id)
  );
}

async function fetchAccommodations(tripId: string): Promise<AccommodationRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('trip_accommodations')
    .select('id, hotel_name, city, check_in_date')
    .eq('trip_id', tripId);
  if (error) {
    throw new Error(`Fetch Trip Accommodations Error: ${error.message}`);
  }
  return (data ?? []) as AccommodationRow[];
}

async function fetchIdsWithAvailability(accommodationIds: string[]): Promise<Set<string>> {
  const { data, error } = await getSupabaseAdmin()
    .from('room_type_counts')
    .select('accommodation_id')
    .in('accommodation_id', accommodationIds);
  if (error) {
    throw new Error(`Fetch Room Type Counts Error: ${error.message}`);
  }
  const rows = (data ?? []) as Array<{ accommodation_id: string }>;
  return new Set(rows.map((row) => row.accommodation_id));
}

export async function fetchTripRunHotels(tripId: string): Promise<TripRunHotelRow[]> {
  const accommodations = await fetchAccommodations(tripId);
  if (accommodations.length === 0) {
    return [];
  }
  const available = await fetchIdsWithAvailability(accommodations.map((row) => row.id));
  return [...accommodations].sort(compareByCheckIn).map((row) => ({
    accommodationId: row.id,
    hotelName: hotelNameOf(row),
    hasAvailability: available.has(row.id),
  }));
}
