import { getSupabaseAdmin } from '@/lib/supabase/admin';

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
      profile_photo_url
    )
  )
`;

export async function getRoomAvailabilityForAccommodation(
  accommodationId: string,
): Promise<RoomAvailability[]> {
  const client = getSupabaseAdmin();

  const { data, error } = await client
    .from('room_availability')
    .select(ROOM_AVAILABILITY_DASHBOARD_QUERY)
    .eq('accommodation_id', accommodationId)
    .order('room_number', { ascending: true });

  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }

  return (data ?? []) as unknown as RoomAvailability[];
}
