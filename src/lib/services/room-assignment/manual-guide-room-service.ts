import { isTripArchived } from '@/lib/helpers/trip-archive';
import { reportRepositoryError } from '@/lib/observability/report-error';
import { fetchTripArchiveFields } from '@/lib/services/trip/trip-archive-guard';
import { TRIP_ARCHIVED_REFUSAL } from '@/lib/services/trip/trip-refusals';

import { fetchAccommodationTripId, fetchAssignmentRoom } from './manual-assignment-context';
import { refusalFromRpcMessage } from './manual-assignment-rules';
import { GENERIC_REFUSAL } from './manual-room-assignment-service';

import type { AssignmentRoom } from './manual-assignment-context';
import type { ArchivableTrip } from '@/lib/helpers/trip-archive';
import type { TripRefusal } from '@/lib/services/trip/trip-refusals';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * The ONE server path for placing a guide in a room by hand (card #680): the archived-trip
 * check for a fast Dutch refusal, then the backend RPC `rpc_assign_guide_room`, which owns every
 * other rule (guide on the trip, one room per hotel, gender lock, capacity). There is no
 * service-role fallback: the guide table has no INSERT grant, the RPC is its only writer.
 */

const ASSIGN_GUIDE_RPC = 'rpc_assign_guide_room';

export type GuideRoomResult =
  | { ok: true; assignmentId: string | null; previousRoomAvailabilityId: string | null }
  | ({ ok: false } & TripRefusal);

export interface GuideRoomContext {
  trip: ArchivableTrip;
  tripId: string;
  room: AssignmentRoom;
}

export interface GuideRoomRequest {
  roomAvailabilityId: string;
  guideId: string;
  /** True moves a guide out of another room of the same hotel; false refuses that. */
  move: boolean;
  /** Session client of the caller: the RPC checks auth.uid(). */
  userClient: SupabaseClient;
}

interface GuideRoomRpcRow {
  room_guide_assignment_id: string | null;
  previous_room_availability_id: string | null;
}

/** Room + trip + archive fields of the request; null when the room belongs to no trip. */
export async function loadGuideRoomContext(
  roomAvailabilityId: string,
): Promise<GuideRoomContext | null> {
  const room = await fetchAssignmentRoom(roomAvailabilityId);
  const tripId = room ? await fetchAccommodationTripId(room.accommodation_id) : null;
  if (!room || !tripId) {
    return null;
  }
  const trip = await fetchTripArchiveFields(tripId);
  return trip ? { trip, tripId, room } : null;
}

function firstRpcRow(data: unknown): GuideRoomRpcRow | null {
  const row = Array.isArray(data) ? data[0] : data;
  return (row as GuideRoomRpcRow | null | undefined) ?? null;
}

function refuse(refusal: TripRefusal): GuideRoomResult {
  return { ok: false, ...refusal };
}

export async function assignGuideToRoom(
  request: GuideRoomRequest,
  context: GuideRoomContext,
): Promise<GuideRoomResult> {
  if (isTripArchived(context.trip)) {
    return refuse(TRIP_ARCHIVED_REFUSAL);
  }
  const { data, error } = await request.userClient.rpc(ASSIGN_GUIDE_RPC, {
    p_guide_id: request.guideId,
    p_room_availability_id: request.roomAvailabilityId,
    p_move: request.move,
  });
  if (error) {
    reportRepositoryError('manual-guide-room.write', error);
    return refuse(refusalFromRpcMessage(error.message) ?? GENERIC_REFUSAL);
  }
  const row = firstRpcRow(data);
  return {
    ok: true,
    assignmentId: row?.room_guide_assignment_id ?? null,
    previousRoomAvailabilityId: row?.previous_room_availability_id ?? null,
  };
}
