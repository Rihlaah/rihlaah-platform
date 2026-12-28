// "GMT+3" labels (contract 2.2). Minutes only when they are not zero: GMT+5:30.

import { MINUTES_PER_HOUR } from './time-constants';
import { getZoneOffsetMinutes } from './zone-offset';

const MINUTE_DIGITS = 2;

/** "GMT+3", "GMT-5", "GMT+0", "GMT+5:30" for an offset in minutes. */
export function formatGmtOffset(offsetMinutes: number): string {
  const sign = offsetMinutes < 0 ? '-' : '+';
  const absolute = Math.abs(offsetMinutes);
  const hours = Math.floor(absolute / MINUTES_PER_HOUR);
  const minutes = absolute % MINUTES_PER_HOUR;
  const minutePart = minutes === 0 ? '' : `:${String(minutes).padStart(MINUTE_DIGITS, '0')}`;
  return `GMT${sign}${hours}${minutePart}`;
}

/** GMT label of a zone at the instant of the event (DST aware). */
export function gmtLabel(timeZone: string, instant: Date | number): string {
  return formatGmtOffset(getZoneOffsetMinutes(timeZone, instant));
}
