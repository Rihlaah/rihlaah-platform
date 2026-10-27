'use server';

import { isTripArchived } from '@/lib/helpers/trip-archive';
import { fetchTripArchiveFields } from '@/lib/services/room-assignment/manual-assignment-context';
import {
  assignPilgrimToRoom,
  FORBIDDEN_REFUSAL,
  loadContextSources,
  refused,
} from '@/lib/services/room-assignment/manual-room-assignment-service';
import {
  buildArchivedOutcome,
  buildDeniedOutcome,
  performAutomaticRoomAssignment,
} from '@/lib/services/room-assignment/room-assignment-service';
import { assertAccommodationOwnership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import { createSupabaseServerClient } from '@/lib/supabase/server';

import type { ManualAssignmentResult } from '@/lib/services/room-assignment/manual-room-assignment-service';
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
    if (isTripArchived(await fetchTripArchiveFields(tripId))) {
      return buildArchivedOutcome();
    }
    return await performAutomaticRoomAssignment(accommodationId, tripId, caller.actorId);
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return buildDeniedOutcome(error.publicMessage);
    }
    throw error;
  }
}

/**
 * Places one pilgrim in one room by hand (card #467). The cookie session
 * decides who the caller is (organizer of the room's trip, or an admin with
 * an org grant); the server then enforces the archived-trip, gender-lock and
 * capacity rules and answers a stable `code` + Dutch `error` on refusal.
 */
export async function assignPilgrimToRoomAction(
  roomAvailabilityId: string,
  pilgrimId: string,
): Promise<ManualAssignmentResult> {
  const sources = await loadContextSources(roomAvailabilityId, pilgrimId);
  if (!sources) {
    return refused(FORBIDDEN_REFUSAL);
  }
  try {
    const caller = await assertAccommodationOwnership(
      sources.room.accommodation_id,
      sources.tripId,
    );
    const userClient = await createSupabaseServerClient();
    const request = { roomAvailabilityId, pilgrimId, userClient, assignedBy: caller.actorId };
    return await assignPilgrimToRoom(request, sources);
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return refused(FORBIDDEN_REFUSAL);
    }
    throw error;
  }
}
