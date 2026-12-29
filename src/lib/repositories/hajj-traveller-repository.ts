import type { ArchivableTrip } from '@/lib/helpers/trip-archive';
import type { SupabaseClient } from '@supabase/supabase-js';

// Cards #772 and #773: reads about travellers and pilgrims. They take the SIGNED-IN organiser's
// client, so RLS proves access.

function failed(action: string, error: { message: string }): Error {
  return new Error(`Hajj traveller: ${action} failed: ${error.message}`);
}

export async function fetchOrganizerTrip(
  client: SupabaseClient,
  key: { tripId: string; organizationId: string },
): Promise<ArchivableTrip | null> {
  const { data, error } = await client
    .from('trips')
    .select('status, end_date')
    .eq('id', key.tripId)
    .eq('organization_id', key.organizationId)
    .maybeSingle();
  if (error) {
    throw failed('reading the trip', error);
  }
  return data;
}

export async function fetchTripTraveller(
  client: SupabaseClient,
  key: { tripId: string; pilgrimId: string },
): Promise<{ hajj_registration_id: string | null } | null> {
  const { data, error } = await client
    .from('trip_pilgrims')
    .select('hajj_registration_id')
    .eq('trip_id', key.tripId)
    .eq('pilgrim_id', key.pilgrimId)
    .maybeSingle();
  if (error) {
    throw failed('reading the traveller', error);
  }
  return data;
}

/** How many travellers of one registration are on the trip. */
export async function countRegistrationTravellers(
  client: SupabaseClient,
  key: { tripId: string; registrationId: string },
): Promise<number> {
  const { count, error } = await client
    .from('trip_pilgrims')
    .select('pilgrim_id', { count: 'exact', head: true })
    .eq('trip_id', key.tripId)
    .eq('hajj_registration_id', key.registrationId);
  if (error) {
    throw failed('counting the travellers', error);
  }
  return count ?? 0;
}

export interface PilgrimLogin {
  id: string;
  email: string | null;
  auth_user_id: string | null;
}

/** How existing pilgrims of the organisation sign in. */
export async function fetchPilgrimLogins(
  client: SupabaseClient,
  key: { pilgrimIds: string[]; organizationId: string },
): Promise<PilgrimLogin[]> {
  const { data, error } = await client
    .from('pilgrims')
    .select('id, email, auth_user_id')
    .eq('organization_id', key.organizationId)
    .in('id', key.pilgrimIds);
  if (error) {
    throw failed('reading the logins', error);
  }
  return data ?? [];
}
