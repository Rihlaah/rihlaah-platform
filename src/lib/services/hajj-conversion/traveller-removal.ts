import 'server-only';

import { z } from 'zod';

import { isTripArchived } from '@/lib/helpers/trip-archive';
import { removeHajjPilgrimRpc } from '@/lib/repositories/hajj-conversion-repository';
import {
  countRegistrationTravellers,
  fetchOrganizerTrip,
  fetchTripTraveller,
} from '@/lib/repositories/hajj-traveller-repository';
import { HajjRegistrationActionError } from '@/lib/services/hajj-registration-actions/action-error';
import {
  type HajjOrganizerCaller,
  openHajjOrganizerSession,
} from '@/lib/services/hajj-registration-actions/open-registration';
import { authenticateOrganizer } from '@/lib/services/organizer/organizer-auth';
import { OrganizerNotFoundError } from '@/lib/services/organizer/organizer-service-errors';
import { createBearerUserClient } from '@/lib/supabase/bearer';

import type { SupabaseClient } from '@supabase/supabase-js';

// Card #773: a traveller who came onto a hajj trip through a conversion leaves it through the
// database function only, which also sets the registration's status. A pilgrim who was added by
// hand is removed the normal way.

const BEARER_PREFIX = 'Bearer ';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOT_FOUND_MESSAGE = 'Not found';

const removalSchema = z.object({
  reason: z.enum(['wrong_trip', 'dropped_out']).nullable().optional(),
});

export interface HajjTravellerRequest extends HajjOrganizerCaller {
  tripId: string;
  pilgrimId: string;
}

export interface HajjTravellerInfo {
  hajjTraveller: boolean;
  /** The last one of the registration on the trip: the organiser then gives the reason. */
  lastTraveller: boolean;
}

interface TravellerKey {
  client: SupabaseClient;
  organizationId: string;
  tripId: string;
  pilgrimId: string;
}

/** The trip and the traveller's row, both as the organiser may read them. */
async function readTraveller({ client, organizationId, tripId, pilgrimId }: TravellerKey) {
  if (!UUID_PATTERN.test(tripId) || !UUID_PATTERN.test(pilgrimId)) {
    throw new OrganizerNotFoundError(NOT_FOUND_MESSAGE);
  }
  const trip = await fetchOrganizerTrip(client, { tripId, organizationId });
  if (!trip) {
    throw new OrganizerNotFoundError(NOT_FOUND_MESSAGE);
  }
  const row = await fetchTripTraveller(client, { tripId, pilgrimId });
  return { trip, registrationId: row?.hajj_registration_id ?? null };
}

/**
 * A read only, so the module may be off: a pilgrim added by hand stays removable the normal way.
 */
export async function describeHajjTraveller(
  request: HajjTravellerRequest,
): Promise<HajjTravellerInfo> {
  const { organizationId } = await authenticateOrganizer(
    request.authHeader,
    request.organizationId,
  );
  const client = createBearerUserClient((request.authHeader ?? '').slice(BEARER_PREFIX.length));
  const { tripId, pilgrimId } = request;
  const { registrationId } = await readTraveller({ client, organizationId, tripId, pilgrimId });
  if (!registrationId) {
    return { hajjTraveller: false, lastTraveller: false };
  }
  const count = await countRegistrationTravellers(client, { tripId, registrationId });
  return { hajjTraveller: true, lastTraveller: count <= 1 };
}

export async function removeHajjTraveller(request: HajjTravellerRequest & { body: unknown }) {
  const { client, organizationId } = await openHajjOrganizerSession(request);
  const parsed = removalSchema.safeParse(request.body);
  if (!parsed.success) {
    throw new HajjRegistrationActionError('INVALID_PAYLOAD');
  }
  const { tripId, pilgrimId } = request;
  const traveller = await readTraveller({ client, organizationId, tripId, pilgrimId });
  if (isTripArchived(traveller.trip)) {
    throw new HajjRegistrationActionError('TRIP_ARCHIVED');
  }
  if (!traveller.registrationId) {
    throw new HajjRegistrationActionError('HAJJ_PILGRIM_NOT_FOUND');
  }
  const reason = parsed.data.reason ?? null;
  const result = await removeHajjPilgrimRpc({ tripId, pilgrimId, reason });
  if (!result.ok) {
    throw new HajjRegistrationActionError(result.code);
  }
  const { status, remaining_travellers: remainingTravellers } = result.data;
  return { status, remainingTravellers };
}
