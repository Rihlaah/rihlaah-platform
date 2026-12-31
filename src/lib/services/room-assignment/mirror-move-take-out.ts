import { reportRepositoryError } from '@/lib/observability/report-error';
import { REFUSAL_DUTCH_TEXT } from '@/lib/services/trip/trip-refusals';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { SupabaseClient } from '@supabase/supabase-js';

/** Card #866: takes a pilgrim out of their room in another hotel, as "Niet geplaatst" does there. */

/** Stored Dutch text, like every reason under "Niet geplaatst". */
const DEFAULT_REASON = 'Handmatig uit kamer verwijderd';

export interface TakeOutRequest {
  pilgrimId: string;
  /** The hotel to leave, and the rooms of the pilgrim there. */
  accommodationId: string;
  roomIds: string[];
  /** The hotel the organizer took them out of: its reason is copied. */
  sourceAccommodationId: string;
  /** Session client of the caller: row-level security checks the organizer and the trip. */
  userClient: SupabaseClient;
}

async function fetchReasonOf(pilgrimId: string, accommodationId: string): Promise<string> {
  const { data, error } = await getSupabaseAdmin()
    .from('unassigned_pilgrim_reasons')
    .select('reason')
    .eq('pilgrim_id', pilgrimId)
    .eq('accommodation_id', accommodationId)
    .order('created_at', { ascending: false })
    .limit(1);
  if (error) {
    reportRepositoryError('mirror-move.read-reason', error);
  }
  const [row] = (data ?? []) as Array<{ reason: string }>;
  return row?.reason ?? DEFAULT_REASON;
}

/** The pilgrim has left the room by now, so a reason that cannot be stored is only reported. */
async function copyReason(request: TakeOutRequest): Promise<void> {
  const { pilgrimId, accommodationId, sourceAccommodationId } = request;
  const reason = await fetchReasonOf(pilgrimId, sourceAccommodationId);
  const { error } = await getSupabaseAdmin()
    .from('unassigned_pilgrim_reasons')
    .insert({ pilgrim_id: pilgrimId, accommodation_id: accommodationId, reason });
  if (error) {
    reportRepositoryError('mirror-move.store-reason', error);
  }
}

/** The Dutch text of the refusal, or null when the pilgrim has no room in the hotel any more. */
export async function takePilgrimOutOfHotel(request: TakeOutRequest): Promise<string | null> {
  const { data, error } = await request.userClient
    .from('room_assignments')
    .delete()
    .eq('pilgrim_id', request.pilgrimId)
    .in('room_availability_id', request.roomIds)
    .select('id');
  if (error) {
    reportRepositoryError('mirror-move.take-out', error);
  }
  // Row-level security refuses a delete without an error: it just deletes nothing.
  if (error || (data ?? []).length === 0) {
    return REFUSAL_DUTCH_TEXT.generic;
  }
  await copyReason(request);
  return null;
}
