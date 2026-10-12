'use server';

import {
  buildDeniedOutcome,
  performAutomaticRoomAssignment,
} from '@/lib/services/room-assignment/room-assignment-service';
import { assertAccommodationOwnership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';

import type { RoomAssignmentOutcome } from '@/lib/services/room-assignment/types';

/**
 * Wipes and rewrites the accommodation's room assignments (card #283). The
 * cookie session decides who the caller is: they must be an organizer of the
 * accommodation's trip (an admin only through an org grant for that org), and
 * the accommodation must belong to `tripId`. Anyone else gets a denied outcome
 * before anything is written. `assigned_by` is the resolved caller (null for
 * an acting admin), never a client-supplied id.
 */
export async function runAutomaticRoomAssignment(
  accommodationId: string,
  tripId: string,
): Promise<RoomAssignmentOutcome> {
  try {
    const caller = await assertAccommodationOwnership(accommodationId, tripId);
    return await performAutomaticRoomAssignment(accommodationId, tripId, caller.actorId);
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return buildDeniedOutcome(error.publicMessage);
    }
    throw error;
  }
}
