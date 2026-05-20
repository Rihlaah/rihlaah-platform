import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { RoomTypeCount } from '@/lib/types';

// Server-side fetch for room_type_counts. Same admin-routing pattern as
// the room-availability and unassigned-reasons fetchers: avoids the RLS
// evaluation cost that was tripping the PostgREST statement timeout when
// the kamerindeling page fires multiple cold queries in parallel.

export async function getRoomTypeCountsForAccommodation(
  accommodationId: string,
): Promise<RoomTypeCount[]> {
  const client = getSupabaseAdmin();

  const { data, error } = await client
    .from('room_type_counts')
    .select('*')
    .eq('accommodation_id', accommodationId)
    .order('room_type', { ascending: true });

  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }

  return (data ?? []) as RoomTypeCount[];
}
