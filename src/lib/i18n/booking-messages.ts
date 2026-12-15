import { API_ERROR_CODES } from '@/lib/helpers/api-error';
import { GENERIC_ERROR_MESSAGE } from '@/lib/utils/backend-error-message';

import { dutchText } from './dutch-text';

import type { Translate } from './translate';

// Card #703: booking hooks and edge functions answer with a Dutch sentence (the
// default of a call without a language). A screen shows a known sentence in
// the reader's language and passes anything else (a raw technical error, text
// an edge function already wrote in the request language) through unchanged.

const dutch = dutchText('bookings');

const KNOWN_KEYS = new Map<string, string>([
  [dutch('errors.loadBookingDetail'), 'errors.loadBookingDetail'],
  [GENERIC_ERROR_MESSAGE, 'apiErrors.INTERNAL'],
  ...Object.entries(API_ERROR_CODES).map(([code, entry]): [string, string] => [
    entry.message,
    `apiErrors.${code}`,
  ]),
]);

/** `translate` reads the `bookings` namespace. */
export function translateBookingMessage(message: string, translate: Translate): string {
  const key = KNOWN_KEYS.get(message);
  return key ? translate(key) : message;
}
