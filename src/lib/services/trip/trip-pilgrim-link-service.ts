import { getOrganizationBranding } from '@/lib/actions/branding';
import { sendBrandedActivationEmail } from '@/lib/email/account-activation';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { issueActivationLink } from '@/lib/services/auth/account-activation-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { formatDateDutch } from '@/lib/utils/date-utils';

import { TRIP_API_MESSAGES } from './trip-api-messages';
import { guardOrganizer, isOrganizerFromDifferentOrg } from './trip-auth-guard';
import { findTripBookingNumber } from './trip-booking-number';

export interface AddPilgrimResult {
  linkData?: Record<string, unknown>;
  authError?: string;
  authStatus?: number;
  notFoundError?: string;
  conflictError?: string;
  validationError?: string;
  dbError?: string;
}

async function fetchTripOrganization(tripId: string): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('trips')
    .select('organization_id')
    .eq('id', tripId)
    .single();

  if (error || !data) {
    return null;
  }

  return data.organization_id;
}

async function pilgrimBelongsToOrg(pilgrimId: string, organizationId: string): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from('pilgrims')
    .select('organization_id')
    .eq('id', pilgrimId)
    .maybeSingle();

  return !error && data?.organization_id === organizationId;
}

const UNIQUE_VIOLATION_CODE = '23505';
const ALREADY_LINKED_MESSAGE = TRIP_API_MESSAGES.pilgrimAlreadyLinked;

type InsertLinkOutcome = { linkData: Record<string, unknown> } | { alreadyLinked: true };

async function insertTripPilgrimLink(
  tripId: string,
  pilgrimId: string,
  roomTypeBooked: string,
): Promise<InsertLinkOutcome> {
  const supabaseAdmin = getSupabaseAdmin();
  const bookingNumber = await findTripBookingNumber(supabaseAdmin, tripId, pilgrimId);
  const { data, error } = await supabaseAdmin
    .from('trip_pilgrims')
    .insert({
      trip_id: tripId,
      pilgrim_id: pilgrimId,
      room_type_booked: roomTypeBooked,
      co_bookers_together: false,
      booking_number: bookingNumber,
    })
    .select()
    .single();

  if (error?.code === UNIQUE_VIOLATION_CODE) {
    return { alreadyLinked: true };
  }

  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }

  return { linkData: data as Record<string, unknown> };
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
  organizationId: string,
): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('id')
    .eq('auth_user_id', authUserId)
    .eq('organization_id', organizationId)
    .single();

  if (error || !data?.id) {
    return null;
  }

  return data.id;
}

async function callUpdatePilgrimStatusRpc(userId: string, organizationId: string): Promise<void> {
  await getSupabaseAdmin().rpc('update_pilgrim_status_for_user', {
    p_user_id: userId,
    p_organization_id: organizationId,
  });
}

async function fetchUserStatus(userId: string, organizationId: string): Promise<string | null> {
  const { data } = await getSupabaseAdmin()
    .from('users')
    .select('status')
    .eq('id', userId)
    .eq('organization_id', organizationId)
    .single();
  return data?.status ?? null;
}

async function fetchPilgrimDetails(
  pilgrimId: string,
): Promise<{ email: string | null; firstName: string | null } | null> {
  const { data } = await getSupabaseAdmin()
    .from('pilgrims')
    .select('email, first_name')
    .eq('id', pilgrimId)
    .single();
  return data
    ? { email: data.email as string | null, firstName: data.first_name as string | null }
    : null;
}

interface TripDetails {
  name: string | null;
  startDate: string | null;
  endDate: string | null;
}

async function fetchTripDetails(tripId: string): Promise<TripDetails> {
  const { data } = await getSupabaseAdmin()
    .from('trips')
    .select('trip_name, start_date, end_date')
    .eq('id', tripId)
    .single();

  return {
    name: (data?.trip_name as string | null) ?? null,
    startDate: (data?.start_date as string | null) ?? null,
    endDate: (data?.end_date as string | null) ?? null,
  };
}

// Card #618: an /activeren token link instead of a Supabase recovery link;
// null for an account that can sign in already (it gets no activation mail).
async function generateActivationLink(userId: string) {
  const result = await issueActivationLink(userId);
  return result.kind === 'issued' ? result : null;
}

async function maybeSendActivationEmail(params: {
  userId: string;
  pilgrimId: string;
  tripId: string;
  organizationId: string;
}): Promise<void> {
  const pilgrimDetails = await fetchPilgrimDetails(params.pilgrimId);
  if (!pilgrimDetails?.email) {
    return;
  }

  const [activation, tripDetails, { branding }] = await Promise.all([
    generateActivationLink(params.userId),
    fetchTripDetails(params.tripId),
    getOrganizationBranding(params.organizationId),
  ]);

  if (!activation) {
    return;
  }

  await sendBrandedActivationEmail({
    to: pilgrimDetails.email,
    firstName: pilgrimDetails.firstName || null,
    tripName: tripDetails.name ?? undefined,
    tripStartDate: formatDateDutch(tripDetails.startDate) || undefined,
    tripEndDate: formatDateDutch(tripDetails.endDate) || undefined,
    tripStartDateValue: tripDetails.startDate ?? null,
    tripEndDateValue: tripDetails.endDate ?? null,
    activationLink: activation.link,
    app: activation.app,
    platformLogin: activation.platformLogin,
    branding,
    ccOrganization: true,
    organizationId: params.organizationId,
    isOrganizer: false,
  });
}

async function activateAfterLink(params: {
  pilgrimId: string;
  tripId: string;
  organizationId: string;
}): Promise<void> {
  try {
    const authUserId = await fetchPilgrimAuthUserId(params.pilgrimId);
    if (!authUserId) {
      return;
    }

    const userId = await fetchUserIdByAuthUser(authUserId, params.organizationId);
    if (!userId) {
      return;
    }

    await callUpdatePilgrimStatusRpc(userId, params.organizationId);

    const status = await fetchUserStatus(userId, params.organizationId);
    if (status !== 'active') {
      return;
    }

    await maybeSendActivationEmail({ ...params, userId });
  } catch {
    // Non-critical — do not fail the request
  }
}

export async function addPilgrimToTrip(params: {
  authHeader: string | null;
  tripId: string;
  pilgrimId: string;
  roomTypeBooked: string;
}): Promise<AddPilgrimResult> {
  const { authHeader, tripId, pilgrimId, roomTypeBooked } = params;

  const tripOrganizationId = await fetchTripOrganization(tripId);
  const authResult = await guardOrganizer(authHeader, tripOrganizationId ?? undefined);
  if (!authResult.user) {
    return {
      authError: authResult.error ?? (await serverMessage('access.unauthorized')),
      authStatus: authResult.status,
    };
  }

  if (!tripOrganizationId) {
    return { notFoundError: TRIP_API_MESSAGES.tripNotFound };
  }

  if (
    isOrganizerFromDifferentOrg(
      authResult.user.role,
      authResult.user.organizationId,
      tripOrganizationId,
    )
  ) {
    return {
      authError: await serverMessage('access.addPilgrimOtherOrg'),
      authStatus: 403,
    };
  }

  // The pilgrim must belong to the trip's org too — otherwise an authorized
  // organizer could link a pilgrim from another tenant into their own trip.
  if (!(await pilgrimBelongsToOrg(pilgrimId, tripOrganizationId))) {
    return { notFoundError: TRIP_API_MESSAGES.pilgrimNotFound };
  }

  const outcome = await insertTripPilgrimLink(tripId, pilgrimId, roomTypeBooked);
  if ('alreadyLinked' in outcome) {
    return { conflictError: ALREADY_LINKED_MESSAGE };
  }

  await activateAfterLink({ pilgrimId, tripId, organizationId: tripOrganizationId });

  return { linkData: outcome.linkData };
}
