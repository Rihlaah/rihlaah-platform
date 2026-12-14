import { knownMessages } from '@/lib/i18n/known-messages';
import { localizeRefusalText } from '@/lib/services/trip/trip-refusals';

import type { Translate } from '@/lib/i18n/translate';

// Card #703: the hooks of the room edit screen keep a Dutch message in their
// error state (their tests compare it). The Dutch text comes from the nl
// catalog; the screen shows it in the reader's language through
// translateRoomEditError. A refusal that came from the server is already in the
// language of the request; one raised in the browser is translated here.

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

export interface RoomEditErrorTranslators {
  /** Namespace trips.rooms.errors */
  errors: Translate;
  /** Namespace trips.refusals */
  refusals: Translate;
}

/** The message in the reader's language when it is one of ours or a known refusal, else unchanged. */
export function translateRoomEditError(
  message: string,
  translators: RoomEditErrorTranslators,
): string {
  const fromErrors = roomEditErrors.translate(message, translators.errors);
  return localizeRefusalText(fromErrors, translators.refusals);
}
