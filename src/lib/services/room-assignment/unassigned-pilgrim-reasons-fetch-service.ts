import { getSupabaseAdmin } from '@/lib/supabase/admin';

// Server-side fetch for unassigned-pilgrim reasons on the kamerindeling
// page. The browser version selected pilgrim:pilgrims(*) which both
// overfetched and forced the pilgrim RLS policy to evaluate per row.
// Same admin-routing pattern as room-availability-fetch-service.

const UNASSIGNED_REASONS_DASHBOARD_QUERY = `
  id,
  accommodation_id,
  pilgrim_id,
  reason,
  created_at,
  updated_at,
  created_by,
  pilgrim:pilgrims(
    id,
    first_name,
    last_name,
    email,
    mobile,
    profile_photo_url
  )
`;

export async function getUnassignedReasonsForAccommodation(accommodationId: string) {
  const client = getSupabaseAdmin();

  const { data, error } = await client
    .from('unassigned_pilgrim_reasons')
    .select(UNASSIGNED_REASONS_DASHBOARD_QUERY)
    .eq('accommodation_id', accommodationId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }

  return data ?? [];
}
