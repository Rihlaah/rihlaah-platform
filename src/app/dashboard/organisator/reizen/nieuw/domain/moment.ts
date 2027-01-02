// Local date-and-clock arithmetic for the trip wizard. Every time is the clock of the place itself,
// so it is computed in UTC, which has no clock change that could move it.

import { addDaysToDateOnly } from '@/lib/utils/time-zone/date-only';

export interface Moment {
  date: string;
  time: string;
}

const MINUTES_PER_DAY = 24 * 60;

export function addDays(date: string, days: number): string {
  return addDaysToDateOnly(date, days) ?? '';
}

export function minutesOfDay(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

const twoDigits = (value: number): string => String(value).padStart(2, '0');

export function addMinutes(moment: Moment, minutes: number): Moment {
  if (!moment.date || !moment.time) {
    return moment;
  }
  const total = minutesOfDay(moment.time) + minutes;
  const days = Math.floor(total / MINUTES_PER_DAY);
  const rest = total - days * MINUTES_PER_DAY;
  return {
    date: addDays(moment.date, days),
    time: `${twoDigits(Math.floor(rest / 60))}:${twoDigits(rest % 60)}`,
  };
}

/** The first time the clock shows `time` from `moment` on. */
export function firstAtOrAfter(moment: Moment, time: string): Moment {
  const isNextDay = minutesOfDay(time) < minutesOfDay(moment.time);
  return { date: isNextDay ? addDays(moment.date, 1) : moment.date, time };
}

/** The last time the clock shows `time` before `moment`. */
export function lastBefore(moment: Moment, time: string): Moment {
  const isSameDay = minutesOfDay(time) < minutesOfDay(moment.time);
  return { date: isSameDay ? moment.date : addDays(moment.date, -1), time };
}
