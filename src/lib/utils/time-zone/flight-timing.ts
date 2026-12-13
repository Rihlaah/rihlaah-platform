// Flight timing across time zones (contract 2.6, identical in platform and mobile).
//
// A flight stores the departure date and two clock times, each local to its
// airport. There is no arrival date, so the arrival instant is the EARLIEST
// instant after the departure whose wall time in the arrival zone equals the
// arrival time (one leg is assumed shorter than 24 hours).

import { dutchText } from '@/lib/i18n/dutch-text';

import { addDaysToDateOnly, diffDateOnlyDays } from './date-only';
import { MINUTES_PER_HOUR, MS_PER_MINUTE } from './time-constants';
import { wallTimeToInstant } from './wall-time';

import type { Translate } from '@/lib/i18n/translate';

const FIRST_CANDIDATE_OFFSET = -1;
const LAST_CANDIDATE_OFFSET = 2;
const MINUS_SIGN = '−';

export interface FlightTimingInput {
  departureDate: string | null | undefined;
  departureTime: string | null | undefined;
  departureZone: string | null | undefined;
  arrivalTime: string | null | undefined;
  arrivalZone: string | null | undefined;
}

type KnownFlightTimes = { [Key in keyof FlightTimingInput]-?: string };

export interface FlightTiming {
  /** Calendar day of the arrival at the arrival airport, YYYY-MM-DD. */
  arrivalDate: string;
  /** arrivalDate minus departureDate in calendar days (+1 = lands the next day). */
  dayOffset: number;
  durationMinutes: number;
}

function candidateArrivalDates(departureDate: string): string[] {
  const dates: string[] = [];
  for (let offset = FIRST_CANDIDATE_OFFSET; offset <= LAST_CANDIDATE_OFFSET; offset += 1) {
    const date = addDaysToDateOnly(departureDate, offset);
    if (date) {
      dates.push(date);
    }
  }
  return dates;
}

function earliestArrivalAfter(
  departure: Date,
  input: KnownFlightTimes,
): { arrivalDate: string; arrival: Date } | null {
  let earliest: { arrivalDate: string; arrival: Date } | null = null;
  for (const arrivalDate of candidateArrivalDates(input.departureDate)) {
    const arrival = wallTimeToInstant(arrivalDate, input.arrivalTime, input.arrivalZone);
    const isAfterDeparture = arrival !== null && arrival.getTime() > departure.getTime();
    if (arrival && isAfterDeparture && (!earliest || arrival < earliest.arrival)) {
      earliest = { arrivalDate, arrival };
    }
  }
  return earliest;
}

/** Arrival date, day offset and duration; null when a zone, date or time is missing or unusable. */
export function flightTiming(input: FlightTimingInput): FlightTiming | null {
  const { departureDate, departureTime, departureZone, arrivalTime, arrivalZone } = input;
  if (!departureDate || !departureTime || !departureZone || !arrivalTime || !arrivalZone) {
    return null;
  }
  const departure = wallTimeToInstant(departureDate, departureTime, departureZone);
  if (!departure) {
    return null;
  }
  const found = earliestArrivalAfter(departure, {
    departureDate,
    departureTime,
    departureZone,
    arrivalTime,
    arrivalZone,
  });
  const dayOffset = found ? diffDateOnlyDays(departureDate, found.arrivalDate) : null;
  if (!found || dayOffset === null) {
    return null;
  }
  const durationMs = found.arrival.getTime() - departure.getTime();
  return {
    arrivalDate: found.arrivalDate,
    dayOffset,
    durationMinutes: Math.round(durationMs / MS_PER_MINUTE),
  };
}

/** "6 u 15 min", "8 u", "45 min". */
export function formatFlightDuration(durationMinutes: number): string {
  const hours = Math.floor(durationMinutes / MINUTES_PER_HOUR);
  const minutes = durationMinutes % MINUTES_PER_HOUR;
  if (hours === 0) {
    return `${minutes} min`;
  }
  return minutes === 0 ? `${hours} u` : `${hours} u ${minutes} min`;
}

/** "+1 dag", "+2 dagen", "−1 dag"; '' when the flight lands on the departure day. */
export function formatDayOffset(
  dayOffset: number,
  translate: Translate = dutchText('trips.timeZone'),
): string {
  if (dayOffset === 0) {
    return '';
  }
  const sign = dayOffset > 0 ? '+' : MINUS_SIGN;
  return translate('dayOffset', { sign, count: Math.abs(dayOffset) });
}
