// Date helpers for flight cards. Flight times are local airport times and
// there is no arrival date column, so the arrival day is derived: from the
// two airport time zones when both are known (contract 2.6), otherwise from
// the clock times, where an earlier arrival clock time means the flight
// landed after midnight (the routes are mostly eastbound).

import { addDaysToDateOnly } from './time-zone/date-only';
import { flightTiming } from './time-zone/flight-timing';

const CLOCK_TIME_LENGTH = 5;

function toClockTime(time: string | null | undefined): string {
  return time ? time.slice(0, CLOCK_TIME_LENGTH) : '';
}

/** True when both times exist and the arrival clock time is before the departure. */
export function arrivesNextDay(
  departureTime: string | null | undefined,
  arrivalTime: string | null | undefined,
): boolean {
  const departure = toClockTime(departureTime);
  const arrival = toClockTime(arrivalTime);
  if (!departure || !arrival) {
    return false;
  }
  return arrival < departure;
}

/** The parts of a flight segment that decide on which day it lands. */
export interface FlightEnds {
  departure_date?: string | null;
  departure_time?: string | null;
  /** IANA zone of the departure airport; null for old data. */
  departure_time_zone?: string | null;
  arrival_time?: string | null;
  /** IANA zone of the arrival airport; null for old data. */
  arrival_time_zone?: string | null;
}

/**
 * Calendar days between the departure and the arrival at the arrival airport
 * (+1 = lands the next day). Exact when both zones are known; the clock-time
 * guess otherwise.
 */
export function arrivalDayOffset(flight: FlightEnds): number {
  const timing = flightTiming({
    departureDate: flight.departure_date,
    departureTime: flight.departure_time,
    departureZone: flight.departure_time_zone,
    arrivalTime: flight.arrival_time,
    arrivalZone: flight.arrival_time_zone,
  });
  if (timing) {
    return timing.dayOffset;
  }
  return arrivesNextDay(flight.departure_time, flight.arrival_time) ? 1 : 0;
}

/** Calendar day (YYYY-MM-DD) of the arrival; null without a departure date. */
export function arrivalDateOf(flight: FlightEnds): string | null {
  if (!flight.departure_date) {
    return null;
  }
  return addDaysToDateOnly(flight.departure_date, arrivalDayOffset(flight));
}
