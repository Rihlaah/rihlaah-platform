import { knownMessages } from '@/lib/i18n/known-messages';

import type { Translate } from '@/lib/i18n/translate';

// Card #703: the hooks of the room edit screen keep a Dutch message in their
// error state (their tests compare it). The Dutch text comes from the nl
// catalog; the screen shows it in the reader's language through
// translateRoomEditError. Any other text (a server refusal) is shown as it is.

const roomEditErrors = knownMessages('trips.rooms.errors', [
  'loadTrip',
  'loadRooms',
  'renameRoom',
  'removeRoom',
  'removePilgrim',
  'addPilgrim',
  'addGuide',
  'removeGuide',
  'archivedAllocation',
]);

export const ROOM_EDIT_ERRORS = roomEditErrors.dutch;

/** The message in the reader's language when it is one of ours, else unchanged. */
export function translateRoomEditError(message: string, translate: Translate): string {
  return roomEditErrors.translate(message, translate);
}
