'use server';

import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { isRoomAssignmentRunMode } from '@/lib/services/room-assignment/run-mode';
import { fetchTripRunOverview } from '@/lib/services/room-assignment/trip-run-overview';
import { performTripRoomAssignment } from '@/lib/services/room-assignment/trip-run-service';
import { isTripArchivedById } from '@/lib/services/trip/trip-archive-guard';
import { assertTripOwnership, TripNotFoundOrForbidden } from '@/lib/services/trip/trip-auth-guard';
import {
  localizeRefusalText,
  REFUSAL_DUTCH_TEXT,
  TRIP_ARCHIVED_MESSAGE,
} from '@/lib/services/trip/trip-refusals';

import type {
  TripRunOutcome,
  TripRunOverview,
} from '@/lib/services/room-assignment/trip-run-types';
import type { RoomAssignmentRunMode } from '@/lib/services/room-assignment/types';
import type { AuthenticatedUser } from '@/lib/services/trip/trip-auth-guard';

/** Card #866: the automatic assignment of all hotels of a trip. */

/** Null for an unknown or foreign trip: a server action that throws here would answer 500. */
async function findTripOrganizer(tripId: string): Promise<AuthenticatedUser | null> {
  try {
    return await assertTripOwnership(tripId);
  } catch (error) {
    if (error instanceof TripNotFoundOrForbidden) {
      return null;
    }
    throw error;
  }
}

/** Nothing was read or written; the text is in the language of the request. */
async function refusedRun(dutchText: string): Promise<TripRunOutcome> {
  const translate = await getRequestTranslator('trips.refusals');
  return { success: false, hotels: [], errors: [localizeRefusalText(dutchText, translate)] };
}

/**
 * Assigns every hotel of the trip that has kamerbeschikbaarheid in one run. The cookie session
 * decides who the caller is: an organizer of the trip's organization, or an admin through an org
 * grant for it. `assigned_by` is that caller (null for an acting admin), never a client value.
 */
export async function runTripRoomAssignment(
  tripId: string,
  mode: RoomAssignmentRunMode,
): Promise<TripRunOutcome> {
  if (!isRoomAssignmentRunMode(mode)) {
    return refusedRun(REFUSAL_DUTCH_TEXT.generic);
  }
  const organizer = await findTripOrganizer(tripId);
  if (!organizer) {
    return refusedRun(REFUSAL_DUTCH_TEXT.forbidden);
  }
  if (await isTripArchivedById(tripId)) {
    return refusedRun(TRIP_ARCHIVED_MESSAGE);
  }
  return performTripRoomAssignment({ tripId, assignedBy: organizer.actorId, mode });
}

/** What the question before that run shows; null when the caller does not organize the trip. */
export async function getTripRunOverviewAction(tripId: string): Promise<TripRunOverview | null> {
  return (await findTripOrganizer(tripId)) ? fetchTripRunOverview(tripId) : null;
}
