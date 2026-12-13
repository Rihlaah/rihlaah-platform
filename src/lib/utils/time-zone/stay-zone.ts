// The zone of the hotel the group stays in on a date, and the one-tap hint
// of the Tijdzone select (contract D4).

import { dateOnlyToNoonUtc, dateOnlyToUtcMs, formatDateOnly } from './date-only';
import { formatGmtOffset } from './gmt-label';
import { getZoneOffsetMinutes, isValidTimeZone } from './zone-offset';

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

function shortDayMonth(date: string): string {
  return formatDateOnly(date, { day: 'numeric', month: 'short' }).replaceAll('.', '');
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
  return {
    zone: input.stay.zone,
    message: `Op ${shortDayMonth(input.date)} verblijft de groep in ${input.stay.place} (${gmt}).`,
    actionLabel: `Gebruik ${gmt}`,
  };
}
