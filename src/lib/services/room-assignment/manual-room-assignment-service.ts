import { reportRepositoryError } from '@/lib/observability/report-error';
import { fetchTripArchiveFields } from '@/lib/services/trip/trip-archive-guard';
import { REFUSAL_DUTCH_TEXT } from '@/lib/services/trip/trip-refusals';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import {
  buildManualAssignmentContext,
  fetchAccommodationTripId,
  fetchAssignmentRoom,
  fetchAssignmentTripPilgrim,
} from './manual-assignment-context';
import {
  evaluateManualAssignment,
  OTHER_HOTEL_CODE,
  otherHotelRefusal,
  refusalFromRpcMessage,
} from './manual-assignment-rules';

import type { ContextSources } from './manual-assignment-context';
import type { RoomRefusal } from './manual-assignment-rules';
import type { TripRefusal } from '@/lib/services/trip/trip-refusals';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * The ONE server path for placing a pilgrim in a room by hand (card #467):
 * TypeScript pre-check for a fast Dutch refusal, then the backend RPC
 * `rpc_assign_pilgrim_room` (which enforces the same rules in the DB).
 */

const ASSIGN_ROOM_RPC = 'rpc_assign_pilgrim_room';
const FUNCTION_NOT_FOUND_CODE = 'PGRST202';
const ASSIGNMENT_WITH_PILGRIM = `*, pilgrim:pilgrims(id, first_name, last_name, email, mobile, profile_photo_url, is_staff)`;

export const FORBIDDEN_REFUSAL: TripRefusal = {
  code: 'FORBIDDEN',
  error: REFUSAL_DUTCH_TEXT.forbidden,
};
export const GENERIC_REFUSAL: TripRefusal = { code: 'INTERNAL', error: REFUSAL_DUTCH_TEXT.generic };

export type ManualAssignmentResult =
  { ok: true; assignment: Record<string, unknown> | null } | ({ ok: false } & RoomRefusal);

export interface ManualAssignmentRequest {
  roomAvailabilityId: string;
  pilgrimId: string;
  /** Session client of the caller: the RPC checks auth.uid(). */
  userClient: SupabaseClient;
  assignedBy: string | null;
  /** Card #803: the organizer confirmed a placement in another hotel than booked. */
  otherHotelConfirmed?: boolean;
}

export function refused(refusal: RoomRefusal): ManualAssignmentResult {
  return { ok: false, ...refusal };
}

/** Room + trip + trip pilgrim for the request; null when any is missing. */
export async function loadContextSources(
  roomAvailabilityId: string,
  pilgrimId: string,
): Promise<ContextSources | null> {
  const room = await fetchAssignmentRoom(roomAvailabilityId);
  const tripId = room ? await fetchAccommodationTripId(room.accommodation_id) : null;
  if (!room || !tripId) {
    return null;
  }
  const [trip, tripPilgrim] = await Promise.all([
    fetchTripArchiveFields(tripId),
    fetchAssignmentTripPilgrim(tripId, pilgrimId),
  ]);
  return trip && tripPilgrim ? { trip, tripId, room, tripPilgrim } : null;
}

async function insertAssignmentDirectly(
  request: ManualAssignmentRequest,
): Promise<{ message: string; details?: string | null } | null> {
  const { error } = await getSupabaseAdmin()
    .from('room_assignments')
    .insert({
      room_availability_id: request.roomAvailabilityId,
      pilgrim_id: request.pilgrimId,
      assigned_by: request.assignedBy,
      ...(request.otherHotelConfirmed ? { other_hotel_confirmed: true } : {}),
    });
  return error ?? null;
}

async function writeAssignment(
  request: ManualAssignmentRequest,
  tripPilgrimId: string,
): Promise<RoomRefusal | null> {
  // The third parameter is only sent when needed: a database without it knows no upgrade hotel.
  const { error } = await request.userClient.rpc(ASSIGN_ROOM_RPC, {
    p_trip_pilgrim_id: tripPilgrimId,
    p_room_availability_id: request.roomAvailabilityId,
    ...(request.otherHotelConfirmed ? { p_other_hotel_confirmed: true } : {}),
  });
  // Until the backend RPC is deployed, fall back to the pre-checked insert.
  const writeError =
    error?.code === FUNCTION_NOT_FOUND_CODE ? await insertAssignmentDirectly(request) : error;
  if (!writeError) {
    return null;
  }
  reportRepositoryError('manual-room-assignment.write', writeError);
  if (writeError.message === OTHER_HOTEL_CODE) {
    return otherHotelRefusal(writeError.details);
  }
  return refusalFromRpcMessage(writeError.message) ?? GENERIC_REFUSAL;
}

async function clearStoredReason(pilgrimId: string, accommodationId: string): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from('unassigned_pilgrim_reasons')
    .delete()
    .eq('pilgrim_id', pilgrimId)
    .eq('accommodation_id', accommodationId);
  if (error) {
    reportRepositoryError('manual-room-assignment.clear-reason', error);
  }
}

async function fetchCreatedAssignment(
  request: ManualAssignmentRequest,
): Promise<Record<string, unknown> | null> {
  const { data } = await getSupabaseAdmin()
    .from('room_assignments')
    .select(ASSIGNMENT_WITH_PILGRIM)
    .eq('room_availability_id', request.roomAvailabilityId)
    .eq('pilgrim_id', request.pilgrimId)
    .maybeSingle();
  return (data as Record<string, unknown> | null) ?? null;
}

export async function assignPilgrimToRoom(
  request: ManualAssignmentRequest,
  sources: ContextSources,
): Promise<ManualAssignmentResult> {
  const refusal = evaluateManualAssignment(await buildManualAssignmentContext(sources));
  const writeRefusal = refusal ?? (await writeAssignment(request, sources.tripPilgrim.id));
  if (writeRefusal) {
    return refused(writeRefusal);
  }
  await clearStoredReason(request.pilgrimId, sources.room.accommodation_id);
  return { ok: true, assignment: await fetchCreatedAssignment(request) };
}
