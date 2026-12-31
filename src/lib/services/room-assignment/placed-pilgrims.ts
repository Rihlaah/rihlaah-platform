import { getSupabaseAdmin } from '@/lib/supabase/admin';

/**
 * Who has a room by now. A run is not one transaction: another organizer may change rooms
 * between its planning and its writes.
 */

/** The pilgrims with a room in this hotel, whichever run or person put them there. */
export async function readPilgrimIdsInHotel(accommodationId: string): Promise<Set<string>> {
  const { data, error } = await getSupabaseAdmin()
    .from('room_assignments')
    .select('pilgrim_id, room_availability!inner(accommodation_id)')
    .eq('room_availability.accommodation_id', accommodationId);
  if (error) {
    throw new Error(`Read Placed Pilgrims Error: ${error.message}`);
  }
  return new Set((data ?? []).map((row) => row.pilgrim_id as string));
}
