// The trip name the wizard proposes from the flights, "16 t/m 24 januari (Saudia)" (card #853).

import { formatDateOnly } from '@/lib/utils/time-zone/date-only';

import type { TripCreationData } from './wizard-data';
import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';

const MONTH_LENGTH = 'YYYY-MM'.length;
const DAY: Intl.DateTimeFormatOptions = { day: 'numeric' };
const DAY_AND_MONTH: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' };

/** `translate` reads trips.create.tripName. Empty without the dates of both journeys. */
export function proposedTripName(
  trip: Pick<TripCreationData, 'start_date' | 'end_date' | 'heenvlucht'>,
  translate: Translate,
  locale: EnabledLocale,
): string {
  const { start_date: start, end_date: end, heenvlucht } = trip;
  if (!start || !end) {
    return '';
  }
  const isSameMonth = start.slice(0, MONTH_LENGTH) === end.slice(0, MONTH_LENGTH);
  const from = formatDateOnly(start, isSameMonth ? DAY : DAY_AND_MONTH, locale);
  const period = translate('period', { from, until: formatDateOnly(end, DAY_AND_MONTH, locale) });
  const airline = heenvlucht[0]?.airline.trim();
  return airline ? translate('periodWithAirline', { period, airline }) : period;
}

/** The organizer's own name, else the proposal. */
export function tripNameOf(data: TripCreationData, proposal: string): string {
  return data.trip_name_edited ? data.trip_name : proposal;
}
