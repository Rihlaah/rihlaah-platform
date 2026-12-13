// A moment is a timestamp (booking created, paid at, last login, upload, ...).
// It is shown in the viewer's zone with a GMT badge (contract 2.5). Calendar
// dates (YYYY-MM-DD) never convert and get no badge (contract D6).

import { formatDateNumeric, formatDateTimeNumeric, parseDateOnly } from '../date-time';
import { gmtLabel } from './gmt-label';
import { instantToWallTime } from './wall-time';

export type MomentFormat = 'dateTime' | 'date' | 'time';

export interface MomentView {
  /** "13-12-2026 16:32" ("13-12-2026" for the date format, "16:32" for the time format). */
  text: string;
  /** "GMT+3"; null for the date format and for calendar dates. */
  badge: string | null;
}

function toInstant(value: string | Date): Date | null {
  const instant = typeof value === 'string' ? new Date(value) : value;
  return Number.isNaN(instant.getTime()) ? null : instant;
}

/** The moment in `timeZone`, or null when the value is empty or not a date. */
export function formatMoment(
  value: string | Date | null | undefined,
  timeZone: string,
  format: MomentFormat = 'dateTime',
): MomentView | null {
  if (!value) {
    return null;
  }
  if (parseDateOnly(value)) {
    return format === 'time' ? null : { text: formatDateNumeric(value), badge: null };
  }
  const instant = toInstant(value);
  if (!instant) {
    return null;
  }
  if (format === 'date') {
    return { text: formatDateNumeric(instant, timeZone), badge: null };
  }
  if (format === 'time') {
    return { text: instantToWallTime(instant, timeZone).time, badge: gmtLabel(timeZone, instant) };
  }
  return { text: formatDateTimeNumeric(instant, timeZone), badge: gmtLabel(timeZone, instant) };
}
