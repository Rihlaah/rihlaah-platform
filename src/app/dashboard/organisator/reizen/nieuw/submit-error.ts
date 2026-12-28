import { dutchText } from '@/lib/i18n/dutch-text';
import { localizeRefusalText } from '@/lib/services/trip/trip-refusals';

import type { Translate } from '@/lib/i18n/translate';

const OPAQUE_SERVER_MESSAGES = ['Failed to create trip', 'Internal server error'];

/**
 * The banner for a failed trip creation: Dutch, or in the language of
 * `translate` (namespace trips.refusals); a server refusal that is already
 * Dutch is translated too (card #703).
 */
export function resolveSubmitError(
  message: string,
  translate: Translate = dutchText('trips.refusals'),
): string {
  if (message.includes('duplicate key value violates unique constraint')) {
    return translate('duplicateTripCode');
  }
  if (message.includes('Database error')) {
    return translate('databaseError', { message });
  }
  if (!message || OPAQUE_SERVER_MESSAGES.includes(message)) {
    return translate('createFailed');
  }
  return localizeRefusalText(message, translate);
}
