import { fetchOrganizationHajjEnabled } from '@/lib/repositories/hajj-dashboard-repository';
import { isHajjTrip } from '@/lib/utils/trip-type';

import type { Trip } from '@/lib/types/trip';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Card #766: a Hajj trip of an organisation with the module off is read the way an archived trip
 * is, so every screen of the trip hides its edit controls. `hajj_read_only` tells the two apart.
 * This locks the screens only; the database has no such rule.
 */
export async function withHajjReadOnly<T extends Pick<Trip, 'type' | 'organization_id' | 'status'>>(
  client: SupabaseClient,
  trip: T,
): Promise<T> {
  if (!isHajjTrip(trip) || (await fetchOrganizationHajjEnabled(client, trip.organization_id))) {
    return trip;
  }
  return { ...trip, status: 'archived', hajj_read_only: true };
}
