// The zone of the hotel the group stays in on a date, and the one-tap hint
// of the Tijdzone select (contract D4).

import { dutchText } from '@/lib/i18n/dutch-text';

import { dateOnlyToNoonUtc, dateOnlyToUtcMs, formatDateOnly } from './date-only';
import { formatGmtOffset } from './gmt-label';
import { getZoneOffsetMinutes, isValidTimeZone } from './zone-offset';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';

export interface StayZoneSource {
  city: string;
  check_in_date: string;
  check_out_date: string;
  time_zone?: string | null;
}

export interface StayZone {
  zone: string;
  /** City of the stay, shown in the hint ("Medina"). */
  place: string;
}

export interface StayHint {
  zone: string;
  message: string;
  actionLabel: string;
}

export interface StayHintInput {
  stay: StayZone | null;
  selectedZone: string;
  date: string;
  /** Translator of `trips.timeZone`; Dutch when omitted. */
  translate?: Translate;
  /** Language of the date in the message; Dutch when omitted. */
  locale?: EnabledLocale;
}

function coversDate(stay: StayZoneSource, date: string): boolean {
  return stay.check_in_date <= date && date <= stay.check_out_date;
}

/**
 * Zone of the stay that covers `date` (check-in and check-out days included).
 * On an overlap, the stay checked into latest wins. Null when no stay covers
 * the date or the stay has no known zone.
 */
export function findStayZone(stays: ReadonlyArray<StayZoneSource>, date: string): StayZone | null {
  if (dateOnlyToUtcMs(date) === null) {
    return null;
  }
  const covering = stays
    .filter((stay) => isValidTimeZone(stay.time_zone) && coversDate(stay, date))
    .sort((first, second) => second.check_in_date.localeCompare(first.check_in_date));
  const latest = covering[0];
  return latest?.time_zone ? { zone: latest.time_zone, place: latest.city } : null;
}

function shortDayMonth(date: string, locale: EnabledLocale | undefined): string {
  return formatDateOnly(date, { day: 'numeric', month: 'short' }, locale).replaceAll('.', '');
}

/** A hint when the stay's offset on `date` differs from the selected zone's. */
export function buildStayHint(input: StayHintInput): StayHint | null {
  const noon = dateOnlyToNoonUtc(input.date);
  if (!input.stay || !noon || !isValidTimeZone(input.selectedZone)) {
    return null;
  }
  const stayOffset = getZoneOffsetMinutes(input.stay.zone, noon);
  if (stayOffset === getZoneOffsetMinutes(input.selectedZone, noon)) {
    return null;
  }
  const gmt = formatGmtOffset(stayOffset);
  const translate = input.translate ?? dutchText('trips.timeZone');
  return {
    zone: input.stay.zone,
    message: translate('stayMessage', {
      date: shortDayMonth(input.date, input.locale),
      place: input.stay.place,
      gmt,
    }),
    actionLabel: translate('stayAction', { gmt }),
  };
}
