// The flights of one direction as a journey (card #853): on which day each one leaves and lands,
// and how long the group waits in between.

import { arrivalDateOf } from '@/lib/utils/flight-dates';
import { diffDateOnlyDays } from '@/lib/utils/time-zone/date-only';
import { wallTimeToInstant } from '@/lib/utils/time-zone/wall-time';

import { addDays, minutesOfDay } from './moment';

import type { Direction, TripCreationData } from './wizard-data';
import type { FlightSegmentData } from '@/lib/types';

const MS_PER_MINUTE = 60_000;

/** "sv 200, SV1420" -> ["SV200", "SV1420"]. */
export function parseFlightNumbers(text: string): string[] {
  return text
    .split(/[,;]/)
    .map((number) => number.replace(/\s/g, '').toUpperCase())
    .filter(Boolean);
}

export function journeyOf(data: TripCreationData, direction: Direction): FlightSegmentData[] {
  return direction === 'heen' ? data.heenvlucht : data.terugvlucht;
}

/** The trip date a segment without its own date departs on. */
export function tripDateOf(data: TripCreationData, direction: Direction): string {
  return direction === 'heen' ? data.start_date : data.end_date;
}

/** The local day a segment lands; a segment without its own date departs on the trip date. */
export function landingDateOf(segment: FlightSegmentData, tripDate: string): string {
  const departureDate = segment.flight_date || tripDate;
  return arrivalDateOf({ ...segment, departure_date: departureDate }) ?? departureDate;
}

/**
 * The day a connecting flight departs: when the previous one lands, or the day after when its
 * clock time has then already passed (landing at 23:25, leaving at 01:40).
 */
export function connectionDateOf(
  previous: FlightSegmentData,
  next: Pick<FlightSegmentData, 'departure_time'>,
  tripDate: string,
): string {
  const landingDate = landingDateOf(previous, tripDate);
  const hasTimes = Boolean(previous.arrival_time && next.departure_time);
  const isNextDay =
    hasTimes && minutesOfDay(next.departure_time) < minutesOfDay(previous.arrival_time);
  return isNextDay ? addDays(landingDate, 1) : landingDate;
}

/**
 * The segments of a journey after an edit. A segment that departed right after the previous one
 * landed keeps doing so; any other date is the organizer's own and stays.
 */
export function withFollowingSegmentDates(
  before: FlightSegmentData[],
  after: FlightSegmentData[],
  tripDate: string,
): FlightSegmentData[] {
  const result: FlightSegmentData[] = [];
  after.forEach((segment, index) => {
    const previous = before[index - 1];
    const wasFollowing =
      previous &&
      segment.flight_date === connectionDateOf(previous, before[index] ?? segment, tripDate);
    const last = result[index - 1];
    result.push(
      wasFollowing && last
        ? { ...segment, flight_date: connectionDateOf(last, segment, tripDate) }
        : segment,
    );
  });
  return result;
}

/** The journey on another departure day; the days between its flights stay the same. */
export function withDepartureDate(
  journey: FlightSegmentData[],
  departureDate: string,
): FlightSegmentData[] {
  const days = diffDateOnlyDays(journey[0]?.flight_date, departureDate);
  if (days !== null) {
    return journey.map((segment) => ({
      ...segment,
      flight_date: segment.flight_date ? addDays(segment.flight_date, days) : '',
    }));
  }
  const dated: FlightSegmentData[] = [];
  for (const segment of journey) {
    const previous = dated.at(-1);
    const date = previous ? connectionDateOf(previous, segment, departureDate) : departureDate;
    dated.push({ ...segment, flight_date: date });
  }
  return dated;
}

/** Minutes on the ground between two flights; null when a time is missing or they overlap. */
export function layoverMinutes(
  previous: FlightSegmentData,
  next: FlightSegmentData,
  tripDate: string,
): number | null {
  const landingZone = previous.arrival_time_zone || next.departure_time_zone || 'UTC';
  const departureZone = next.departure_time_zone || previous.arrival_time_zone || 'UTC';
  const landing = wallTimeToInstant(
    landingDateOf(previous, tripDate),
    previous.arrival_time,
    landingZone,
  );
  const departure = wallTimeToInstant(
    next.flight_date || tripDate,
    next.departure_time,
    departureZone,
  );
  if (!landing || !departure || departure < landing) {
    return null;
  }
  return Math.round((departure.getTime() - landing.getTime()) / MS_PER_MINUTE);
}

export interface FlightCard {
  segment: FlightSegmentData;
  departureDate: string;
  arrivalDate: string;
  /** Days between the departure of the journey and this landing. */
  dayOffset: number;
  /** Waiting time before this flight; null for the first one or when unknown. */
  layover: number | null;
}

export function flightCardsOf(journey: FlightSegmentData[], tripDate: string): FlightCard[] {
  const journeyDate = journey[0]?.flight_date || tripDate;
  return journey.map((segment, index) => {
    const arrivalDate = landingDateOf(segment, tripDate);
    const previous = journey[index - 1];
    return {
      segment,
      departureDate: segment.flight_date || tripDate,
      arrivalDate,
      dayOffset: segment.arrival_time ? (diffDateOnlyDays(journeyDate, arrivalDate) ?? 0) : 0,
      layover: previous ? layoverMinutes(previous, segment, tripDate) : null,
    };
  });
}

export function isFlightSegmentComplete(segment: FlightSegmentData): boolean {
  return Boolean(
    segment.flight_number.trim() &&
    segment.departure_airport_id &&
    segment.arrival_airport_id &&
    segment.departure_time &&
    segment.arrival_time &&
    segment.airline_id,
  );
}

/** "Jeddah - King Abdulaziz International Airport" -> "Jeddah". */
export function airportCity(airportText: string): string {
  return airportText.split(' - ')[0];
}

/** False while the organizer has neither looked up nor filled in a flight. */
export function hasFlights(journey: FlightSegmentData[]): boolean {
  return journey.some((segment) => segment.flight_number || segment.departure_time);
}

/** True when the typed numbers are not (all) the flights of the journey. */
export function hasUnfetchedNumbers(data: TripCreationData, direction: Direction): boolean {
  const typed = parseFlightNumbers(data.flight_numbers[direction]);
  const fetched = journeyOf(data, direction).flatMap((segment) =>
    parseFlightNumbers(segment.flight_number),
  );
  return typed.join() !== fetched.join();
}

/** The trip runs from the first departure to the last landing. */
export function withTripDates(data: TripCreationData): TripCreationData {
  const lastFlight = data.terugvlucht.at(-1);
  return {
    ...data,
    start_date: data.heenvlucht[0]?.flight_date || data.start_date,
    end_date: lastFlight?.flight_date ? landingDateOf(lastFlight, data.end_date) : data.end_date,
  };
}
