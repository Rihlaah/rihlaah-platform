import { type PersonTypeConfig, resolvePersonTypes } from '@/lib/types/person-type';

import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Resolves the person-type configuration that applies to a trip:
 * trip override ?? organization default ?? DEFAULT_PERSON_TYPES.
 * Query errors are treated as "no config" so a transient read failure
 * degrades to the defaults instead of breaking the caller.
 */
export async function fetchPersonTypesForTrip(
  supabase: SupabaseClient,
  organizationId: string,
  tripId: string,
): Promise<PersonTypeConfig[]> {
  const [organizationSettings, tripSettings] = await Promise.all([
    supabase
      .from('organization_booking_settings')
      .select('persons_config')
      .eq('organization_id', organizationId)
      .maybeSingle(),
    supabase
      .from('trip_booking_settings')
      .select('persons_config_override')
      .eq('trip_id', tripId)
      .maybeSingle(),
  ]);
  return resolvePersonTypes(
    tripSettings.data?.persons_config_override ?? null,
    organizationSettings.data?.persons_config ?? null,
  );
}
