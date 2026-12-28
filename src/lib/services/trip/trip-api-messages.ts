import { knownMessages } from '@/lib/i18n/known-messages';

import type { Translate } from '@/lib/i18n/translate';

// Card #703: Dutch answers of the trip services that a route sends on. The
// Dutch text is the nl catalog's (trips.apiMessages); the route answers in the
// language of the request through localizeTripApiMessage.

const tripApiMessages = knownMessages('trips.apiMessages', [
  'pilgrimAlreadyLinked',
  'tripNotFound',
  'pilgrimNotFound',
]);

export const TRIP_API_MESSAGES = tripApiMessages.dutch;

/** A trip-service message in the language of `translate` (namespace trips.apiMessages); unknown text unchanged. */
export function localizeTripApiMessage(message: string, translate: Translate): string {
  return tripApiMessages.translate(message, translate);
}
