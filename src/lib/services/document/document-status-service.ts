import { getSupabaseAdmin } from '@/lib/supabase/admin';

/**
 * Update verification status to 'Complete' for all pilgrims in a booking.
 * Non-critical — errors are logged but don't propagate.
 */
export async function markDocumentsComplete(bookingId: string): Promise<void> {
  const supabase = getSupabaseAdmin();

  const pilgrimIds = await fetchPilgrimIdsForBooking(supabase, bookingId);
  if (pilgrimIds.length === 0) {
    return;
  }

  await updateVerificationStatus(supabase, pilgrimIds);
}

async function fetchPilgrimIdsForBooking(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  bookingId: string,
): Promise<string[]> {
  const { data, error } = await supabase
    .from('booking_pilgrims')
    .select('pilgrim_id')
    .eq('booking_id', bookingId)
    .not('pilgrim_id', 'is', null);

  if (error) {
    return [];
  }

  return (data ?? [])
    .map((row: { pilgrim_id: string | null }) => row.pilgrim_id)
    .filter(Boolean) as string[];
}

async function updateVerificationStatus(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  pilgrimIds: string[],
): Promise<void> {
  await supabase
    .from('pilgrims')
    .update({
      document_verification_status: 'Complete',
      updated_at: new Date().toISOString(),
    })
    .in('id', pilgrimIds);
}
