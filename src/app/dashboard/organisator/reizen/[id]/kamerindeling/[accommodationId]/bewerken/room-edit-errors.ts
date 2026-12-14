import { dutchText } from '@/lib/i18n/dutch-text';

import type { Translate } from '@/lib/i18n/translate';

// Card #703: the hooks of the room edit screen keep a Dutch message in their
// error state (their tests compare it). The Dutch text comes from the nl
// catalog; the screen shows it in the reader's language through
// translateRoomEditError. Any other text (a server refusal) is shown as it is.

const ROOM_EDIT_ERROR_KEYS = [
  'loadTrip',
  'loadRooms',
  'renameRoom',
  'removeRoom',
  'removePilgrim',
  'addPilgrim',
  'addGuide',
  'removeGuide',
  'archivedAllocation',
] as const;

type RoomEditErrorKey = (typeof ROOM_EDIT_ERROR_KEYS)[number];

const dutchErrors = dutchText('trips.rooms.errors');

export const ROOM_EDIT_ERRORS = Object.fromEntries(
  ROOM_EDIT_ERROR_KEYS.map((key) => [key, dutchErrors(key)]),
) as Record<RoomEditErrorKey, string>;

/** The message in the reader's language when it is one of ours, else unchanged. */
export function translateRoomEditError(message: string, translate: Translate): string {
  const key = ROOM_EDIT_ERROR_KEYS.find((candidate) => ROOM_EDIT_ERRORS[candidate] === message);
  return key ? translate(key) : message;
}
