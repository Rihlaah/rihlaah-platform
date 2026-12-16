// A flight time is shown "as on a ticket": the clock of the airport it is
// about, with a muted line that says so. Rows without a zone show the stored
// time and no line.

import { gmtLabel } from './gmt-label';
import { wallTimeToInstant } from './wall-time';
import { isValidTimeZone } from './zone-offset';

import type { Translate } from '@/lib/i18n/translate';

const CLOCK_TIME_LENGTH = 5;

export interface AirportTimeInput {
  /** Calendar day of the time at its airport, YYYY-MM-DD. */
  date: string;
  /** Clock time at the airport, HH:mm or HH:mm:ss. */
  time: string | null | undefined;
  /** IANA zone of the airport; null for old data. */
  zone: string | null | undefined;
  /** Translator of `trips.timeZone`. */
  translate: Translate;
}

export interface AirportTimeView {
  /** HH:mm at the airport; '' when there is no time. */
  time: string;
  /** "Tijd ter plaatse (GMT+3)"; null without a usable zone. */
  zoneLine: string | null;
}

/** The airport clock of a flight time and the line that names its offset. */
export function describeAirportTime(input: AirportTimeInput): AirportTimeView {
  const time = input.time ? input.time.slice(0, CLOCK_TIME_LENGTH) : '';
  const zone = input.zone && isValidTimeZone(input.zone) ? input.zone : null;
  const instant = zone && input.time ? wallTimeToInstant(input.date, input.time, zone) : null;
  if (!zone || !instant) {
    return { time, zoneLine: null };
  }
  return { time, zoneLine: input.translate('airportTime', { gmt: gmtLabel(zone, instant) }) };
}
