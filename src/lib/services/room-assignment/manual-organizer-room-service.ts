import { isTripArchived } from '@/lib/helpers/trip-archive';
import { reportRepositoryError } from '@/lib/observability/report-error';
import { TRIP_ARCHIVED_REFUSAL } from '@/lib/services/trip/trip-refusals';

import { refusalFromRpcMessage } from './manual-assignment-rules';
import { GENERIC_REFUSAL } from './manual-room-assignment-service';

import type { GuideRoomContext } from './manual-guide-room-service';
import type { TripRefusal } from '@/lib/services/trip/trip-refusals';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * The ONE server path for giving an "Organisator (app)" a bed (card #869), like the guide path:
 * the archived-trip check for a fast refusal, then `rpc_assign_organizer_room`, which owns every
 * other rule (person of the company, one room per hotel, capacity).
 */

const ASSIGN_ORGANIZER_RPC = 'rpc_assign_organizer_room';

export type OrganizerRoomResult = { ok: true } | ({ ok: false } & TripRefusal);

export interface OrganizerRoomRequest {
  roomAvailabilityId: string;
  userId: string;
  /** True moves the person out of another room of the same hotel; false refuses that. */
  move: boolean;
  /** Session client of the caller: the RPC checks auth.uid(). */
  userClient: SupabaseClient;
}

export async function assignOrganizerToRoom(
  request: OrganizerRoomRequest,
  context: GuideRoomContext,
): Promise<OrganizerRoomResult> {
  if (isTripArchived(context.trip)) {
    return { ok: false, ...TRIP_ARCHIVED_REFUSAL };
  }
  const { error } = await request.userClient.rpc(ASSIGN_ORGANIZER_RPC, {
    p_user_id: request.userId,
    p_room_availability_id: request.roomAvailabilityId,
    p_move: request.move,
  });
  if (error) {
    reportRepositoryError('manual-organizer-room.write', error);
    return { ok: false, ...(refusalFromRpcMessage(error.message) ?? GENERIC_REFUSAL) };
  }
  return { ok: true };
}
