// Wall time in a zone <-> instant, with Intl only.
//
// A trip time is a date and a clock time at the place where it happens plus
// the IANA zone of that place. These helpers turn it into the instant it
// happens (to compare, sort and convert) and back.

import { MS_PER_DAY, MS_PER_MINUTE } from './time-constants';
import { getZoneOffsetMinutes, isValidTimeZone } from './zone-offset';

const MONTH_INDEX_OFFSET = 1;
const MAX_HOUR = 23;
const MAX_MINUTE = 59;
const TIME_DIGITS = 2;

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_PATTERN = /^(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/;

export interface WallTime {
  /** Calendar day, YYYY-MM-DD. */
  date: string;
  /** Clock time, HH:mm. */
  time: string;
}

interface WallClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

function parseDate(date: string): Pick<WallClock, 'year' | 'month' | 'day'> | null {
  const match = DATE_PATTERN.exec(date);
  if (!match) {
    return null;
  }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const probe = new Date(Date.UTC(year, month - MONTH_INDEX_OFFSET, day));
  const isRealDay =
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - MONTH_INDEX_OFFSET &&
    probe.getUTCDate() === day;
  return isRealDay ? { year, month, day } : null;
}

function parseTime(time: string): Pick<WallClock, 'hour' | 'minute'> | null {
  const match = TIME_PATTERN.exec(time);
  if (!match) {
    return null;
  }
  const [hour, minute] = [Number(match[1]), Number(match[2])];
  return hour <= MAX_HOUR && minute <= MAX_MINUTE ? { hour, minute } : null;
}

function parseWallClock(date: string, time: string): WallClock | null {
  const day = parseDate(date);
  const clock = parseTime(time);
  return day && clock ? { ...day, ...clock } : null;
}

function wallClockAsUtcMs(clock: WallClock): number {
  return Date.UTC(
    clock.year,
    clock.month - MONTH_INDEX_OFFSET,
    clock.day,
    clock.hour,
    clock.minute,
  );
}

// The instants a wall clock can map to: one per offset the zone uses around
// that moment. None in a spring-forward gap, two in a fall-back overlap.
function candidateInstants(timeZone: string, naiveMs: number): number[] {
  const offsetsBefore = getZoneOffsetMinutes(timeZone, naiveMs - MS_PER_DAY);
  const offsetsAfter = getZoneOffsetMinutes(timeZone, naiveMs + MS_PER_DAY);
  const offsets = offsetsBefore === offsetsAfter ? [offsetsBefore] : [offsetsBefore, offsetsAfter];
  return offsets
    .map((offset) => naiveMs - offset * MS_PER_MINUTE)
    .filter((instantMs, index) => getZoneOffsetMinutes(timeZone, instantMs) === offsets[index]);
}

/**
 * The instant at which the wall clock `date` + `time` shows in `timeZone`.
 * A time that does not exist (spring forward) moves to the hour after the gap;
 * a time that happens twice (fall back) is the first pass. Null for unusable input.
 */
export function wallTimeToInstant(date: string, time: string, timeZone: string): Date | null {
  const clock = parseWallClock(date, time);
  if (!clock || !isValidTimeZone(timeZone)) {
    return null;
  }
  const naiveMs = wallClockAsUtcMs(clock);
  const candidates = candidateInstants(timeZone, naiveMs);
  if (candidates.length === 0) {
    return new Date(naiveMs - getZoneOffsetMinutes(timeZone, naiveMs - MS_PER_DAY) * MS_PER_MINUTE);
  }
  return new Date(Math.min(...candidates));
}

function pad(value: number): string {
  return String(value).padStart(TIME_DIGITS, '0');
}

/** The calendar day and clock time `instant` shows in `timeZone`. */
export function instantToWallTime(instant: Date, timeZone: string): WallTime {
  const shifted = new Date(
    instant.getTime() + getZoneOffsetMinutes(timeZone, instant) * MS_PER_MINUTE,
  );
  const date = `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + MONTH_INDEX_OFFSET)}-${pad(shifted.getUTCDate())}`;
  return { date, time: `${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}` };
}
