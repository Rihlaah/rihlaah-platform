import { getSupabaseAdmin } from '@/lib/supabase/admin';

/**
 * The dialog config the trip has saved (cover and gallery photos live in it).
 * `null` when the trip has no settings or no own dialog config. A read error
 * throws, so a caller never mistakes a failed read for "nothing is used".
 */
export async function findSavedModalConfigOverride(tripId: string): Promise<unknown> {
  const { data, error } = await getSupabaseAdmin()
    .from('trip_booking_settings')
    .select('modal_config_override')
    .eq('trip_id', tripId)
    .maybeSingle();
  if (error) {
    throw new Error(`Reading the saved dialog config of the trip failed: ${error.message}`);
  }
  return data?.modal_config_override ?? null;
}
