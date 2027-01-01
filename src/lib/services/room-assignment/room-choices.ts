import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { NO_ROOM_TYPE_PREFERENCE, normalizeRoomType } from './room-matcher';

import type { PilgrimForAssignment } from './types';

/**
 * Card #865: the booked room every person of a trip chose. A choice is a room type plus a number
 * within the booking; persons with the same choice are roommates.
 */

const ROOM_CHOICES_SELECT = `pilgrim_id, preferred_roomtype, preferred_room_number, type,
   bookings!inner(trip_id, booking_number)`;

/** The backend ships the column first; until it is there nobody has chosen a room. */
const MISSING_COLUMN_CODES = ['42703', 'PGRST204'];

const MAIN_BOOKER_TYPE = 'main';

export interface RoomChoice {
  pilgrimId: string;
  bookingNumber: string;
  roomType: string | null;
  roomNumber: number | null;
  isMainBooker: boolean;
}

interface RoomChoiceRow {
  pilgrim_id: string | null;
  preferred_roomtype: string | null;
  preferred_room_number: number | null;
  type: string | null;
  bookings: { trip_id: string; booking_number: string };
}

function toRoomChoices(row: RoomChoiceRow): RoomChoice[] {
  if (!row.pilgrim_id) {
    return [];
  }
  return [
    {
      pilgrimId: row.pilgrim_id,
      bookingNumber: row.bookings.booking_number,
      roomType: row.preferred_roomtype,
      roomNumber: row.preferred_room_number,
      isMainBooker: row.type === MAIN_BOOKER_TYPE,
    },
  ];
}

export async function fetchRoomChoices(tripId: string): Promise<RoomChoice[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_pilgrims')
    .select(ROOM_CHOICES_SELECT)
    .eq('bookings.trip_id', tripId);
  if (error && MISSING_COLUMN_CODES.includes(error.code)) {
    console.error('[room-choices] room number column missing, running without choices', error);
    return [];
  }
  if (error) {
    throw new Error(`Fetch Room Choices Error: ${error.message}`);
  }
  return ((data ?? []) as unknown as RoomChoiceRow[]).flatMap(toRoomChoices);
}

function choiceKey(pilgrimId: string, bookingNumber: string): string {
  return `${pilgrimId}\u0000${bookingNumber}`;
}

/** Null without a number, and for a choice of another room type than the pilgrim booked. */
function roommateGroupOf(pilgrim: PilgrimForAssignment, choice: RoomChoice): string | null {
  const bookedType = normalizeRoomType(pilgrim.room_type_booked);
  const isCurrent = normalizeRoomType(choice.roomType) === bookedType;
  if (choice.roomNumber === null || bookedType === NO_ROOM_TYPE_PREFERENCE || !isCurrent) {
    return null;
  }
  return `${pilgrim.booking_number}\u0000${bookedType}\u0000${choice.roomNumber}`;
}

/** Fills who shares a room and who is the main booker; everything else stays as it is. */
export function applyRoomChoices(
  pilgrims: PilgrimForAssignment[],
  choices: RoomChoice[],
): PilgrimForAssignment[] {
  const choicesByPerson = new Map(
    choices.map((choice) => [choiceKey(choice.pilgrimId, choice.bookingNumber), choice]),
  );
  return pilgrims.map((pilgrim) => {
    const choice = choicesByPerson.get(choiceKey(pilgrim.id, pilgrim.booking_number));
    if (!choice) {
      return pilgrim;
    }
    return {
      ...pilgrim,
      roommate_group: roommateGroupOf(pilgrim, choice),
      is_main_booker: choice.isMainBooker,
    };
  });
}
