'use server';

import { getRequestTranslator } from '@/lib/i18n/server/translator';
import {
  assignGuideToRoom,
  loadGuideRoomContext,
} from '@/lib/services/room-assignment/manual-guide-room-service';
import { assignOrganizerToRoom } from '@/lib/services/room-assignment/manual-organizer-room-service';
import {
  assignPilgrimToRoom,
  FORBIDDEN_REFUSAL,
  loadContextSources,
  refused,
} from '@/lib/services/room-assignment/manual-room-assignment-service';
import {
  buildArchivedOutcome,
  buildDeniedOutcome,
  buildInvalidModeOutcome,
  performAutomaticRoomAssignment,
} from '@/lib/services/room-assignment/room-assignment-service';
import { isRoomAssignmentRunMode } from '@/lib/services/room-assignment/run-mode';
import { isTripArchivedById } from '@/lib/services/trip/trip-archive-guard';
import { assertAccommodationOwnership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import { localizeRefusal, localizeRefusalText } from '@/lib/services/trip/trip-refusals';
import { createSupabaseServerClient } from '@/lib/supabase/server';

import type { GuideRoomResult } from '@/lib/services/room-assignment/manual-guide-room-service';
import type { OrganizerRoomResult } from '@/lib/services/room-assignment/manual-organizer-room-service';
import type { ManualAssignmentResult } from '@/lib/services/room-assignment/manual-room-assignment-service';
import type {
  RoomAssignmentOutcome,
  RoomAssignmentRunMode,
} from '@/lib/services/room-assignment/types';

// Card #703: a refusal or outcome is answered in the language of the request.
async function localizeOutcome(outcome: RoomAssignmentOutcome): Promise<RoomAssignmentOutcome> {
  const translate = await getRequestTranslator('trips.refusals');
  return {
    ...outcome,
    message: outcome.message ? localizeRefusalText(outcome.message, translate) : outcome.message,
    errors: outcome.errors.map((text) => localizeRefusalText(text, translate)),
  };
}

async function localizeResult<Result extends { ok: boolean }>(result: Result): Promise<Result> {
  if (result.ok) {
    return result;
  }
  const translate = await getRequestTranslator('trips.refusals');
  return localizeRefusal(result as Result & { error: string }, translate);
}

/**
 * Runs the automatic assignment of one accommodation (card #283): `rebuild` wipes and rewrites its
 * room assignments, `unplaced_only` only adds (card #865); any other mode is refused. The
 * cookie session decides who the caller is: they must be an organizer of the
 * accommodation's trip (an admin only through an org grant for that org), and
 * the accommodation must belong to `tripId`. Anyone else gets a denied outcome
 * before anything is written. `assigned_by` is the resolved caller (null for
 * an acting admin), never a client-supplied id.
 */
export async function runAutomaticRoomAssignment(
  accommodationId: string,
  tripId: string,
  mode: RoomAssignmentRunMode = 'rebuild',
): Promise<RoomAssignmentOutcome> {
  if (!isRoomAssignmentRunMode(mode)) {
    return await localizeOutcome(buildInvalidModeOutcome());
  }
  try {
    const caller = await assertAccommodationOwnership(accommodationId, tripId);
    if (await isTripArchivedById(tripId)) {
      return await localizeOutcome(buildArchivedOutcome());
    }
    const outcome = await performAutomaticRoomAssignment({
      accommodationId,
      tripId,
      assignedBy: caller.actorId,
      mode,
    });
    return await localizeOutcome(outcome);
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return await localizeOutcome(buildDeniedOutcome(error.publicMessage));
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
  /** Card #803: place although the pilgrim booked another hotel of the stay. */
  otherHotelConfirmed: boolean = false,
): Promise<ManualAssignmentResult> {
  const sources = await loadContextSources(roomAvailabilityId, pilgrimId);
  if (!sources) {
    return await localizeResult(refused(FORBIDDEN_REFUSAL));
  }
  try {
    const caller = await assertAccommodationOwnership(
      sources.room.accommodation_id,
      sources.tripId,
    );
    const userClient = await createSupabaseServerClient();
    const request = {
      roomAvailabilityId,
      pilgrimId,
      userClient,
      assignedBy: caller.actorId,
      ...(otherHotelConfirmed === true ? { otherHotelConfirmed: true } : {}),
    };
    return await localizeResult(await assignPilgrimToRoom(request, sources));
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return await localizeResult(refused(FORBIDDEN_REFUSAL));
    }
    throw error;
  }
}

/**
 * Places one guide of the trip in one room, or moves them from another room of the same hotel
 * (card #680). Same ownership rules as `assignPilgrimToRoomAction`; the write is the user-client
 * RPC `rpc_assign_guide_room`, which enforces the guide, gender and capacity rules in the DB.
 * Answers a stable `code` + Dutch `error` on refusal.
 */
export async function assignGuideToRoomAction(
  roomAvailabilityId: string,
  guideId: string,
  move: boolean = false,
): Promise<GuideRoomResult> {
  const context = await loadGuideRoomContext(roomAvailabilityId);
  if (!context) {
    return await localizeResult({ ok: false, ...FORBIDDEN_REFUSAL });
  }
  try {
    await assertAccommodationOwnership(context.room.accommodation_id, context.tripId);
    const userClient = await createSupabaseServerClient();
    const request = { roomAvailabilityId, guideId, move: move === true, userClient };
    return await localizeResult(await assignGuideToRoom(request, context));
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return await localizeResult({ ok: false, ...FORBIDDEN_REFUSAL });
    }
    throw error;
  }
}

/**
 * Gives an "Organisator (app)" a bed in one room, or moves them from another room of the same
 * hotel (card #869). Same ownership rules and refusals as `assignGuideToRoomAction`.
 */
export async function assignOrganizerToRoomAction(
  roomAvailabilityId: string,
  userId: string,
  move: boolean = false,
): Promise<OrganizerRoomResult> {
  const context = await loadGuideRoomContext(roomAvailabilityId);
  if (!context) {
    return await localizeResult({ ok: false, ...FORBIDDEN_REFUSAL });
  }
  try {
    await assertAccommodationOwnership(context.room.accommodation_id, context.tripId);
    const userClient = await createSupabaseServerClient();
    const request = { roomAvailabilityId, userId, move: move === true, userClient };
    return await localizeResult(await assignOrganizerToRoom(request, context));
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return await localizeResult({ ok: false, ...FORBIDDEN_REFUSAL });
    }
    throw error;
  }
}
