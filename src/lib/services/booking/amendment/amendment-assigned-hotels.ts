import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { AmendmentDataError } from './amendment-errors';

/** Card #804: the hotels in which each pilgrim has a room, by pilgrim id. */
export async function fetchAssignedHotels(pilgrimIds: string[]): Promise<Map<string, string[]>> {
  const hotels = new Map<string, string[]>();
  if (pilgrimIds.length === 0) {
    return hotels;
  }
  const { data, error } = await getSupabaseAdmin()
    .from('room_assignments')
    .select('pilgrim_id, room_availability!inner(accommodation_id)')
    .in('pilgrim_id', pilgrimIds);
  if (error) {
    throw new AmendmentDataError(`room assignments read failed: ${error.message}`);
  }
  const rows = (data ?? []) as unknown as Array<{
    pilgrim_id: string;
    room_availability: { accommodation_id: string };
  }>;
  for (const row of rows) {
    const held = hotels.get(row.pilgrim_id) ?? [];
    hotels.set(row.pilgrim_id, [...held, row.room_availability.accommodation_id]);
  }
  return hotels;
}
