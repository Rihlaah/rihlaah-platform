import { isTripArchived } from '@/lib/helpers/trip-archive';
import { TRIP_ARCHIVED_REFUSAL } from '@/lib/services/trip/trip-refusals';

import type { Gender, RoomGenderType } from './types';
import type { ArchivableTrip } from '@/lib/helpers/trip-archive';
import type { TripRefusal } from '@/lib/services/trip/trip-refusals';

/**
 * Server-side rules for placing one pilgrim in one room by hand (card #467).
 * Mirrors what the backend RPC `rpc_assign_pilgrim_room` enforces so the
 * organizer gets the Dutch refusal before any write.
 *
 * - Archived trip (status 'archived' OR end date before today in Amsterdam).
 * - Capacity: only pilgrims with a booked room type ("bed users") take a
 *   place; bedless pilgrims (babies) may always join, as the matcher does.
 * - Gender lock: `room_availability.gender_type` 'Male' / 'Female' (written
 *   by the automatic run). 'Mixed' or NULL means no lock. Bedless pilgrims
 *   are exempt, as they follow their booking's room.
 */

export const ROOM_FULL_REFUSAL: TripRefusal = { code: 'ROOM_FULL', error: 'Deze kamer is vol.' };

const ROOM_GENDER_LOCKED_CODE = 'ROOM_GENDER_LOCKED';
const MEN_ONLY_REFUSAL: TripRefusal = {
  code: ROOM_GENDER_LOCKED_CODE,
  error: 'Deze kamer is voor mannen.',
};
const WOMEN_ONLY_REFUSAL: TripRefusal = {
  code: ROOM_GENDER_LOCKED_CODE,
  error: 'Deze kamer is voor vrouwen.',
};

/** Card #680: the refusals of `rpc_assign_guide_room` that a pilgrim placement never raises. */
const GUIDE_NOT_ON_TRIP_REFUSAL: TripRefusal = {
  code: 'GUIDE_NOT_ON_TRIP',
  error: 'Deze gids hoort niet bij deze reis.',
};
const GUIDE_ALREADY_IN_ROOM_REFUSAL: TripRefusal = {
  code: 'GUIDE_ALREADY_IN_ROOM',
  error: 'Deze gids staat al in een kamer van dit hotel.',
};
const GUIDE_GENDER_UNKNOWN_REFUSAL: TripRefusal = {
  code: 'GUIDE_GENDER_UNKNOWN',
  error:
    'Het geslacht van deze gids is niet ingevuld. Vul dit in bij de gids of kies een kamer zonder geslacht.',
};

export interface ManualAssignmentContext {
  trip: ArchivableTrip;
  roomGenderType: RoomGenderType | null;
  roomPlaces: number;
  bedUsersInRoom: number;
  pilgrimGender: Gender;
  pilgrimNeedsBed: boolean;
}

export function genderLockRefusal(
  roomGenderType: RoomGenderType | null,
  pilgrimGender: Gender,
): TripRefusal | null {
  if (roomGenderType === 'Male' && pilgrimGender !== 'male') {
    return MEN_ONLY_REFUSAL;
  }
  if (roomGenderType === 'Female' && pilgrimGender !== 'female') {
    return WOMEN_ONLY_REFUSAL;
  }
  return null;
}

function capacityRefusal(context: ManualAssignmentContext): TripRefusal | null {
  return context.bedUsersInRoom >= context.roomPlaces ? ROOM_FULL_REFUSAL : null;
}

export function evaluateManualAssignment(context: ManualAssignmentContext): TripRefusal | null {
  if (isTripArchived(context.trip)) {
    return TRIP_ARCHIVED_REFUSAL;
  }
  if (!context.pilgrimNeedsBed) {
    return null;
  }
  return (
    genderLockRefusal(context.roomGenderType, context.pilgrimGender) ?? capacityRefusal(context)
  );
}

const REFUSAL_BY_RPC_MESSAGE: Record<string, TripRefusal> = {
  TRIP_ARCHIVED: TRIP_ARCHIVED_REFUSAL,
  ROOM_FULL: ROOM_FULL_REFUSAL,
  'ROOM_GENDER_LOCKED:men': MEN_ONLY_REFUSAL,
  'ROOM_GENDER_LOCKED:women': WOMEN_ONLY_REFUSAL,
  FORBIDDEN: { code: 'FORBIDDEN', error: 'Geen toegang.' },
  GUIDE_NOT_ON_TRIP: GUIDE_NOT_ON_TRIP_REFUSAL,
  GUIDE_ALREADY_IN_ROOM: GUIDE_ALREADY_IN_ROOM_REFUSAL,
  GUIDE_GENDER_UNKNOWN: GUIDE_GENDER_UNKNOWN_REFUSAL,
};

/** Maps a RAISE message of `rpc_assign_pilgrim_room` or `rpc_assign_guide_room` to its refusal, else null. */
export function refusalFromRpcMessage(message: string | undefined): TripRefusal | null {
  if (!message) {
    return null;
  }
  return REFUSAL_BY_RPC_MESSAGE[message.trim()] ?? null;
}
