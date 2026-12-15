import { isTripEndDateInPast } from '@/lib/helpers/trip-archive';
import { dutchText } from '@/lib/i18n/dutch-text';

import type { Translate } from '@/lib/i18n/translate';

/** Card #562: the error for an end date that already passed (Dutch unless a trips.refusals translator is given), else null. */
export function resolveTripDateError(
  endDate: string,
  now: Date = new Date(),
  translate: Translate = dutchText('trips.refusals'),
): string | null {
  return isTripEndDateInPast(endDate, now) ? translate('endDateInPast') : null;
}
