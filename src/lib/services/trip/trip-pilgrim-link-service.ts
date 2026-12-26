import { throwIfAppDisabled } from '@/lib/auth/app-disabled';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { startAppAccessSafely } from '@/lib/services/app-access/start-app-access';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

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
  /** Card #819: the pilgrim's app has no account pages, so no activation mail went out. */
  accountPagesMissing?: true;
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
    throwIfAppDisabled(error);
    throw new Error(`Database error: ${error.message}`);
  }

  return { linkData: data as Record<string, unknown> };
}

/** The link stands, whatever happens to the access. */
async function startAccessAfterLink(params: {
  pilgrimId: string;
  tripId: string;
  organizationId: string;
}): Promise<{ accountPagesMissing?: true }> {
  const started = await startAppAccessSafely({
    organizationId: params.organizationId,
    scope: { tripId: params.tripId },
    pilgrimIds: [params.pilgrimId],
  });
  return started?.withoutAccountPages.has(params.pilgrimId) ? { accountPagesMissing: true } : {};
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

  const mail = await startAccessAfterLink({
    pilgrimId,
    tripId,
    organizationId: tripOrganizationId,
  });

  return { linkData: outcome.linkData, ...mail };
}
