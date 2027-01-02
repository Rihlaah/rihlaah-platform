import { getSupabaseAdmin } from '@/lib/supabase/admin';

// Server-side fetch for room_assignments by accommodation. The browser
// version chained two PostgREST calls (rooms → room_assignments with a
// nested pilgrim join) and was timing out under RLS on big trips —
// same pattern as the other kamerindeling admin routes.

const ASSIGNMENT_DASHBOARD_QUERY = `
  *,
  pilgrim:pilgrims(
    id,
    first_name,
    last_name,
    email,
    mobile,
    profile_photo_url,
    is_staff
  )
`;

export async function getRoomAssignmentsForAccommodation(accommodationId: string) {
  const client = getSupabaseAdmin();

  const { data: rooms, error: roomsError } = await client
    .from('room_availability')
    .select('id')
    .eq('accommodation_id', accommodationId);

  if (roomsError) {
    throw new Error(`Database error: ${roomsError.message}`);
  }

  if (!rooms || rooms.length === 0) {
    return [];
  }

  const roomIds = rooms.map((room) => room.id);

  const { data, error } = await client
    .from('room_assignments')
    .select(ASSIGNMENT_DASHBOARD_QUERY)
    .in('room_availability_id', roomIds)
    .order('assigned_at', { ascending: true });

  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }

  return data ?? [];
}
