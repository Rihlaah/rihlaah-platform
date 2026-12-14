import { getSupabaseAdmin } from '@/lib/supabase/admin';

// UC-CHAOS-030: places left per limited room type name of a trip
// (rihlaah-backend room_type_places_left: places x count of the offered rows
// minus the room places of its pending and confirmed bookings). A room type
// without a limit (count 0) is not in the map.

interface PlacesLeftRow {
  room_type: string;
  places_left: number;
}

// A failed lookup must never take the booking page down: no limits known.
export async function fetchRoomPlacesLeft(tripId: string): Promise<Map<string, number>> {
  const { data, error } = await getSupabaseAdmin().rpc('room_type_places_left', {
    p_trip_id: tripId,
  });
  if (error) {
    console.warn('[booking page] room places lookup failed', { tripId, message: error.message });
    return new Map();
  }
  return new Map(
    ((data as PlacesLeftRow[] | null) ?? []).map((row) => [row.room_type, row.places_left]),
  );
}

// Sold out once every room type the page offers has no place left.
export function isSoldOutByPlaces(
  roomTypeNames: string[],
  placesLeft: ReadonlyMap<string, number>,
): boolean {
  return (
    roomTypeNames.length > 0 &&
    roomTypeNames.every((name) => (placesLeft.get(name) ?? Number.POSITIVE_INFINITY) <= 0)
  );
}
