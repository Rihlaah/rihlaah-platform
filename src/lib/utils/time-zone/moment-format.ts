// A moment is a timestamp (booking created, paid at, last login, upload, ...).
// It is shown in the viewer's zone, without a zone label. Calendar dates
// (YYYY-MM-DD) never convert (contract D6).

import { formatDateNumeric, formatDateTimeNumeric, parseDateOnly } from '../date-time';
import { instantToWallTime } from './wall-time';

export type MomentFormat = 'dateTime' | 'date' | 'time';

function toInstant(value: string | Date): Date | null {
  const instant = typeof value === 'string' ? new Date(value) : value;
  return Number.isNaN(instant.getTime()) ? null : instant;
}

/** The moment in `timeZone` as text, or null when the value is empty or not a date. */
export function formatMoment(
  value: string | Date | null | undefined,
  timeZone: string,
  format: MomentFormat = 'dateTime',
): string | null {
  if (!value) {
    return null;
  }
  if (parseDateOnly(value)) {
    return format === 'time' ? null : formatDateNumeric(value);
  }
  const instant = toInstant(value);
  if (!instant) {
    return null;
  }
  if (format === 'date') {
    return formatDateNumeric(instant, timeZone);
  }
  if (format === 'time') {
    return instantToWallTime(instant, timeZone).time;
  }
  return formatDateTimeNumeric(instant, timeZone);
}
