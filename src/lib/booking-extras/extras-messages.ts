import { EXTRAS_ERROR_CODES } from '@/lib/booking-extras/extras-assignment';
import {
  EXTRAS_FALLBACK_ERROR,
  EXTRAS_SAVED_MESSAGE,
} from '@/lib/booking-extras/organizer-extras-edit';
import { API_ERROR_CODES } from '@/lib/helpers/api-error';

import type { Translate } from '@/lib/i18n/translate';

// Card #703: the extras helpers keep their Dutch sentences; the screen shows
// the catalog text for a known sentence and passes anything else through.

function knownMessages(): Map<string, string> {
  const known = new Map<string, string>([
    [EXTRAS_SAVED_MESSAGE, 'saved'],
    [EXTRAS_FALLBACK_ERROR, 'errors.fallback'],
  ]);
  for (const code of EXTRAS_ERROR_CODES) {
    known.set(API_ERROR_CODES[code].message, `errors.${code}`);
  }
  return known;
}

const KNOWN_MESSAGES = knownMessages();

/** Translates a Dutch extras message (translate reads `pilgrims.bookingExtras`). */
export function translateExtrasMessage(message: string, translate: Translate): string {
  const key = KNOWN_MESSAGES.get(message);
  return key ? translate(key) : message;
}
