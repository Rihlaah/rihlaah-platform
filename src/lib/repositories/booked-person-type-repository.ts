import type { SupabaseClient } from '@supabase/supabase-js';

interface BookedPersonTypeRow {
  pilgrim_id: string | null;
  person_type_label: string | null;
}

function toLabelMap(rows: BookedPersonTypeRow[]): Map<string, string | null> {
  const labels = new Map<string, string | null>();
  for (const row of rows) {
    if (row.pilgrim_id) {
      labels.set(row.pilgrim_id, row.person_type_label);
    }
  }
  return labels;
}

/**
 * pilgrim_id -> the person-type label that pilgrim was booked under on this
 * trip. The label lives on `booking_pilgrims`; the join through `bookings`
 * scopes it to the trip so a pilgrim travelling on several trips resolves to
 * the right label. Rows come oldest-first so a rebooked pilgrim keeps their
 * most recent label. A read failure degrades to an empty map — the caller
 * then falls back to the unlabeled wording instead of breaking the page.
 */
export async function fetchBookedPersonTypeLabels(
  supabase: SupabaseClient,
  tripId: string,
): Promise<Map<string, string | null>> {
  const { data, error } = await supabase
    .from('booking_pilgrims')
    .select('pilgrim_id, person_type_label, bookings!inner(trip_id)')
    .eq('bookings.trip_id', tripId)
    .order('created_at', { ascending: true });

  if (error) {
    console.error('[fetchBookedPersonTypeLabels] failed to load rows:', error);
    return new Map();
  }

  return toLabelMap((data ?? []) as unknown as BookedPersonTypeRow[]);
}
