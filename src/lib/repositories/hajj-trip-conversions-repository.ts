import { supabase } from '@/lib/supabase/client';

// Card #773: read by the trip page with the organiser's own session, so RLS applies.

/** How many hajj registrations were converted onto this trip. */
export async function countConvertedHajjRegistrations(tripId: string): Promise<number> {
  const { count, error } = await supabase
    .from('hajj_registrations')
    .select('id', { count: 'exact', head: true })
    .eq('trip_id', tripId)
    .eq('status', 'converted');
  if (error) {
    throw new Error(`Hajj trip: counting the converted registrations failed: ${error.message}`);
  }
  return count ?? 0;
}
