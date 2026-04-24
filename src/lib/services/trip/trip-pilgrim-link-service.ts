import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { guardOrganisatorOrAdmin, isOrganisatorFromDifferentOrg } from './trip-auth-guard';

export interface AddPilgrimResult {
  linkData?: Record<string, unknown>;
  authError?: string;
  authStatus?: number;
  notFoundError?: string;
  validationError?: string;
  dbError?: string;
}

async function fetchTripOrganisatie(tripId: string): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('trips')
    .select('organisatie_id')
    .eq('id', tripId)
    .single();

  if (error || !data) {
    return null;
  }

  return data.organisatie_id;
}

async function insertTripPilgrimLink(tripId: string, pilgrimId: string) {
  const { data, error } = await getSupabaseAdmin()
    .from('trip_pilgrims')
    .insert({ trip_id: tripId, pilgrim_id: pilgrimId })
    .select()
    .single();

  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }

  return data;
}

async function fetchPilgrimAuthUserId(pilgrimId: string): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('pilgrims')
    .select('auth_user_id')
    .eq('id', pilgrimId)
    .single();

  if (error || !data?.auth_user_id) {
    return null;
  }

  return data.auth_user_id;
}

async function fetchUserIdByAuthUser(
  authUserId: string,
  organisatieId: string,
): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('id')
    .eq('auth_user_id', authUserId)
    .eq('organisatie_id', organisatieId)
    .single();

  if (error || !data?.id) {
    return null;
  }

  return data.id;
}

async function callUpdatePilgrimStatusRpc(userId: string, organisatieId: string): Promise<void> {
  await getSupabaseAdmin().rpc('update_pilgrim_status_for_user', {
    p_user_id: userId,
    p_organisatie_id: organisatieId,
  });
}

async function updatePilgrimStatusAfterLink(
  pilgrimId: string,
  organisatieId: string,
): Promise<void> {
  try {
    const authUserId = await fetchPilgrimAuthUserId(pilgrimId);
    if (!authUserId) {
      return;
    }

    const userId = await fetchUserIdByAuthUser(authUserId, organisatieId);
    if (!userId) {
      return;
    }

    await callUpdatePilgrimStatusRpc(userId, organisatieId);
  } catch {
    // Status update is non-critical; do not fail the request
  }
}

export async function addPilgrimToTrip(params: {
  authHeader: string | null;
  tripId: string;
  pilgrimId: string;
}): Promise<AddPilgrimResult> {
  const { authHeader, tripId, pilgrimId } = params;

  const authResult = await guardOrganisatorOrAdmin(authHeader);
  if (!authResult.user) {
    return { authError: authResult.error ?? 'Unauthorized', authStatus: authResult.status };
  }

  const tripOrganisatieId = await fetchTripOrganisatie(tripId);
  if (!tripOrganisatieId) {
    return { notFoundError: 'Trip not found' };
  }

  if (
    isOrganisatorFromDifferentOrg(
      authResult.user.role,
      authResult.user.organisatieId,
      tripOrganisatieId,
    )
  ) {
    return {
      authError: 'Forbidden - Cannot add pilgrims to trips from other organisations',
      authStatus: 403,
    };
  }

  const linkData = await insertTripPilgrimLink(tripId, pilgrimId);

  await updatePilgrimStatusAfterLink(pilgrimId, tripOrganisatieId);

  return { linkData: linkData as Record<string, unknown> };
}
