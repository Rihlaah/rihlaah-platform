'use server';

import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { mirrorPilgrimMove } from '@/lib/services/room-assignment/mirror-move-service';
import { isTripArchivedById } from '@/lib/services/trip/trip-archive-guard';
import { assertAccommodationOwnership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import {
  localizeRefusalText,
  REFUSAL_DUTCH_TEXT,
  TRIP_ARCHIVED_MESSAGE,
} from '@/lib/services/trip/trip-refusals';
import { createSupabaseServerClient } from '@/lib/supabase/server';

import type { MirrorMoveOutcome } from '@/lib/services/room-assignment/mirror-move-types';
import type { AuthenticatedUser } from '@/lib/services/trip/trip-auth-guard';

/** Card #866: "Ook in de andere hotels" on the kamerindeling page. */

export interface MirrorPilgrimMoveInput {
  tripId: string;
  /** The hotel where the pilgrim was just moved or taken out of a room. */
  accommodationId: string;
  pilgrimId: string;
}

const refusal = (dutchText: string): MirrorMoveOutcome => ({ hotels: [], error: dutchText });

/** Null for an unknown or foreign hotel, or a hotel of another trip. */
async function findOrganizer({
  accommodationId,
  tripId,
}: MirrorPilgrimMoveInput): Promise<AuthenticatedUser | null> {
  try {
    return await assertAccommodationOwnership(accommodationId, tripId);
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return null;
    }
    throw error;
  }
}

async function mirrorAsOrganizer(input: MirrorPilgrimMoveInput): Promise<MirrorMoveOutcome> {
  const organizer = await findOrganizer(input);
  if (!organizer) {
    return refusal(REFUSAL_DUTCH_TEXT.forbidden);
  }
  if (await isTripArchivedById(input.tripId)) {
    return refusal(TRIP_ARCHIVED_MESSAGE);
  }
  const { tripId, accommodationId, pilgrimId } = input;
  const userClient = await createSupabaseServerClient();
  const assignedBy = organizer.actorId;
  return mirrorPilgrimMove({ tripId, accommodationId, pilgrimId, userClient, assignedBy });
}

/** The reasons in the language of the request. */
async function localizeOutcome({ hotels, error }: MirrorMoveOutcome): Promise<MirrorMoveOutcome> {
  const translate = await getRequestTranslator('trips.refusals');
  return {
    hotels: hotels.map((hotel) =>
      hotel.reason ? { ...hotel, reason: localizeRefusalText(hotel.reason, translate) } : hotel,
    ),
    ...(error ? { error: localizeRefusalText(error, translate) } : {}),
  };
}

/**
 * Copies the situation a pilgrim has in this hotel now to their hotel in every other city of the
 * trip. Call it after the move itself succeeded. The same callers as `assignPilgrimToRoomAction`
 * pass: an organizer of the trip's organization, or an admin through an org grant for it.
 */
export async function mirrorPilgrimMoveAction(
  input: MirrorPilgrimMoveInput,
): Promise<MirrorMoveOutcome> {
  return localizeOutcome(await mirrorAsOrganizer(input));
}
