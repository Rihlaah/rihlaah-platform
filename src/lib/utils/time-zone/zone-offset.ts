// Offset of an IANA time zone at a given instant, computed with Intl only
// (no date library). The offset is never stored: it depends on the date
// (Amsterdam is GMT+1 in December and GMT+2 in July).

import { MS_PER_MINUTE, MS_PER_SECOND } from './time-constants';

const MONTH_INDEX_OFFSET = 1;
const IANA_NAME_PATTERN = /^(?:UTC|[A-Za-z]+(?:\/[A-Za-z0-9_+-]+)+)$/;

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function offsetFormatter(timeZone: string): Intl.DateTimeFormat {
  const cached = formatterCache.get(timeZone);
  if (cached) {
    return cached;
  }
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  formatterCache.set(timeZone, formatter);
  return formatter;
}

function readPart(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): number {
  return Number(parts.find((part) => part.type === type)?.value ?? 0);
}

function wallClockAsUtcMs(timeZone: string, instantMs: number): number {
  const parts = offsetFormatter(timeZone).formatToParts(instantMs);
  return Date.UTC(
    readPart(parts, 'year'),
    readPart(parts, 'month') - MONTH_INDEX_OFFSET,
    readPart(parts, 'day'),
    readPart(parts, 'hour'),
    readPart(parts, 'minute'),
    readPart(parts, 'second'),
  );
}

/** Minutes the zone is ahead of UTC at this instant (Riyadh = 180, New York in July = -240). */
export function getZoneOffsetMinutes(timeZone: string, instant: Date | number): number {
  const instantMs = typeof instant === 'number' ? instant : instant.getTime();
  const wholeSecondMs = Math.floor(instantMs / MS_PER_SECOND) * MS_PER_SECOND;
  return Math.round((wallClockAsUtcMs(timeZone, wholeSecondMs) - wholeSecondMs) / MS_PER_MINUTE);
}

/** True for an IANA zone name the runtime knows ("Asia/Riyadh", "UTC"). */
export function isValidTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || !IANA_NAME_PATTERN.test(value)) {
    return false;
  }
  try {
    offsetFormatter(value);
    return true;
  } catch {
    return false;
  }
}
