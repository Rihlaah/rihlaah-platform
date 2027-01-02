import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { RoomCountMode } from '@/lib/utils/room-count-mode';

/**
 * Card #853: changes who decides the number of rooms of one trip. Call only after the caller was
 * authorised for the trip.
 */

/** Whether any hotel of the trip has a room. */
export async function tripHasRooms(tripId: string): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from('room_availability')
    .select('id, trip_accommodations!inner(trip_id)')
    .eq('trip_accommodations.trip_id', tripId)
    .limit(1);
  if (error) {
    throw new Error(`Fetch Trip Rooms Error: ${error.message}`);
  }
  return (data ?? []).length > 0;
}

/** False, with nothing written, once a hotel of the trip has rooms. */
export async function changeRoomCountMode(tripId: string, mode: RoomCountMode): Promise<boolean> {
  if (await tripHasRooms(tripId)) {
    return false;
  }
  const { error } = await getSupabaseAdmin()
    .from('trips')
    .update({ room_count_mode: mode })
    .eq('id', tripId);
  if (error) {
    throw new Error(`Change Room Count Mode Error: ${error.message}`);
  }
  return true;
}
