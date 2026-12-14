import { dutchText } from '@/lib/i18n/dutch-text';

import type { Translate } from '@/lib/i18n/translate';

/**
 * Card #703: the Dutch texts of the export screens come from the nl catalog
 * (`bookings.exports`). The export rows, reasons and error messages travel as
 * Dutch strings (props, hook state); a screen shows a known sentence in the
 * reader's language and passes anything else through (a warning the export
 * function wrote, a file name).
 */

export const dutchExportText = dutchText('bookings.exports');

const KNOWN_KEYS = [
  'rows.airlineNamelist.title',
  'rows.airlineNamelist.description',
  'rows.airlineNamelist.button',
  'rows.roomList.title',
  'rows.roomList.description',
  'rows.roomList.button',
  'reasons.noFlights',
  'reasons.noPilgrims',
  'reasons.noAccommodations',
  'reasons.noRoomAssignment',
  'reasons.noRoomListYet',
  'errors.unauthorized',
  'errors.forbidden',
  'errors.not_found',
  'errors.no_rooms',
  'errors.network',
  'errors.unknown',
];

const KNOWN_SENTENCES = new Map(KNOWN_KEYS.map((key) => [dutchExportText(key), key]));

/** `translate` reads the `bookings.exports` namespace. */
export function localizeExportText(text: string, translate: Translate): string {
  const key = KNOWN_SENTENCES.get(text);
  return key ? translate(key) : text;
}
