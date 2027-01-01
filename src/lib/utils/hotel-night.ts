// Card #854: the first night a hotel room is needed. For a landing before the organization's limit
// it is the day before the real arrival, which stays in `check_in_date`.

import { addDaysToDateOnly } from '@/lib/utils/time-zone/date-only';
import { MINUTES_PER_HOUR } from '@/lib/utils/time-zone/time-constants';

export const DEFAULT_FIRST_NIGHT_CUTOFF = '12:00';

const CLOCK_TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const HOURS_AND_MINUTES_LENGTH = 5;

/** The local day and clock time the outbound journey lands. */
export interface Landing {
  date: string;
  time: string;
}

interface StayDates {
  check_in_date?: string | null;
  first_night_date?: string | null;
}

/** First day of a stay as a hotel night: a stay without its own first night starts on arrival. */
export function hotelNightStart(stay: StayDates & { check_in_date: string }): string;
export function hotelNightStart(stay: StayDates): string | null | undefined;
export function hotelNightStart(stay: StayDates): string | null | undefined {
  return stay.first_night_date || stay.check_in_date;
}

const DATE_LENGTH = 10;

function dayOf(date: string | null | undefined): string {
  return String(date ?? '').slice(0, DATE_LENGTH);
}

/** The stay a transfer on `date` goes to: the one checked into then, else whose nights start then. */
export function destinationStayOn<Stay extends StayDates>(
  stays: Stay[],
  date: string,
): Stay | undefined {
  return (
    stays.find((stay) => dayOf(stay.check_in_date) === date) ??
    stays.find((stay) => dayOf(hotelNightStart(stay)) === date)
  );
}

/** The limit as HH:MM; Postgres returns HH:MM:SS, and an unset limit is 12:00. */
export function firstNightCutoff(stored: string | null | undefined): string {
  return stored && CLOCK_TIME_PATTERN.test(stored)
    ? stored.slice(0, HOURS_AND_MINUTES_LENGTH)
    : DEFAULT_FIRST_NIGHT_CUTOFF;
}

function minutesOfDay(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * MINUTES_PER_HOUR + minutes;
}

/** The day before the landing date when the landing is before the limit, else the landing date. */
export function proposedFirstNight(landing: Landing, cutoff?: string | null): string {
  const limit = minutesOfDay(firstNightCutoff(cutoff));
  const isEarly = Boolean(landing.time) && minutesOfDay(landing.time) < limit;
  return (isEarly && addDaysToDateOnly(landing.date, -1)) || landing.date;
}
