import { isTripArchived } from '@/lib/helpers/trip-archive';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { ArchivableTrip } from '@/lib/helpers/trip-archive';

/**
 * Server-side reads for the archived-trip rule (card #467 / #506), with the
 * service-role client. Call only after the caller was authorised for the trip.
 */

export async function fetchTripArchiveFields(tripId: string): Promise<ArchivableTrip | null> {
  const { data } = await getSupabaseAdmin()
    .from('trips')
    .select('status, end_date')
    .eq('id', tripId)
    .maybeSingle();
  return (data as ArchivableTrip | null) ?? null;
}

export async function isTripArchivedById(tripId: string): Promise<boolean> {
  return isTripArchived(await fetchTripArchiveFields(tripId));
}
