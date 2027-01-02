import { ROOM_GUIDE_ASSIGNMENTS_EMBED } from '@/lib/helpers/room-guides';
import { ROOM_ORGANIZER_ASSIGNMENTS_EMBED } from '@/lib/helpers/room-organizers';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { getRoomTypePlacesForAccommodation } from './room-type-counts-fetch-service';

import type { RoomTypePlaces } from './types';
import type { RoomAvailability } from '@/lib/types';

// Server-side fetch for the kamerindeling page. The browser version of this
// query routes through the guide RLS policy, which combined with the nested
// assignments → pilgrim join was tripping the PostgREST statement timeout
// on cold connections. Running it with the service-role client avoids the
// per-row RLS subquery cost entirely.

const ROOM_AVAILABILITY_DASHBOARD_QUERY = `
  *,
  assignments:room_assignments(
    id,
    pilgrim_id,
    assigned_at,
    assigned_by,
    pilgrim:pilgrims(
      id,
      first_name,
      last_name,
      email,
      mobile,
      profile_photo_url,
      is_staff
    )
  ),
  ${ROOM_GUIDE_ASSIGNMENTS_EMBED},
  ${ROOM_ORGANIZER_ASSIGNMENTS_EMBED}
`;

type RoomAvailabilityRow = Omit<RoomAvailability, 'places'>;

function attachPlaces(
  rooms: RoomAvailabilityRow[],
  placesByType: RoomTypePlaces,
): RoomAvailability[] {
  return rooms.map((room) => ({
    ...room,
    places: placesByType[room.room_type] ?? 1,
  }));
}

export async function getRoomAvailabilityForAccommodation(
  accommodationId: string,
): Promise<RoomAvailability[]> {
  const client = getSupabaseAdmin();

  const [{ data, error }, placesByType] = await Promise.all([
    client
      .from('room_availability')
      .select(ROOM_AVAILABILITY_DASHBOARD_QUERY)
      .eq('accommodation_id', accommodationId)
      .order('room_number', { ascending: true }),
    getRoomTypePlacesForAccommodation(accommodationId),
  ]);

  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }

  return attachPlaces((data ?? []) as unknown as RoomAvailabilityRow[], placesByType);
}
