// Duration of a journey of one or more flight segments (card #681, bug 5).
//
// The old label subtracted two wall times that belong to different zones
// (Amsterdam 10:25 -> Riyadh 18:40 read "8u 15m" instead of 6 u 15 min). Here
// every segment is measured with the airport zones (contract 2.6) and the
// journey runs from the first departure to the last arrival.

import { flightTiming } from './time-zone/flight-timing';
import { MS_PER_MINUTE } from './time-zone/time-constants';
import { wallTimeToInstant } from './time-zone/wall-time';

import type { FlightEnds } from './flight-dates';

interface TimedSegment {
  departureMs: number;
  arrivalMs: number;
}

function timeSegment(segment: FlightEnds): TimedSegment | null {
  const { departure_date: date, departure_time: time, departure_time_zone: zone } = segment;
  const departure = date && time && zone ? wallTimeToInstant(date, time, zone) : null;
  const timing = flightTiming({
    departureDate: date,
    departureTime: time,
    departureZone: zone,
    arrivalTime: segment.arrival_time,
    arrivalZone: segment.arrival_time_zone,
  });
  if (!departure || !timing) {
    return null;
  }
  const departureMs = departure.getTime();
  return { departureMs, arrivalMs: departureMs + timing.durationMinutes * MS_PER_MINUTE };
}

function timeAllSegments(segments: FlightEnds[]): TimedSegment[] | null {
  const timed = segments.map(timeSegment);
  return timed.every((segment) => segment !== null) ? (timed as TimedSegment[]) : null;
}

function isInOrder(segments: TimedSegment[]): boolean {
  return segments.every(
    (segment, index) => index === 0 || segment.departureMs >= segments[index - 1].arrivalMs,
  );
}

/**
 * Minutes from the first departure to the last arrival; null when a zone, date
 * or time is missing, or when a connection leaves before the previous leg landed.
 */
export function journeyDurationMinutes(segments: FlightEnds[]): number | null {
  const timed = timeAllSegments(segments);
  if (!timed || timed.length === 0 || !isInOrder(timed)) {
    return null;
  }
  const totalMs = timed[timed.length - 1].arrivalMs - timed[0].departureMs;
  return Math.round(totalMs / MS_PER_MINUTE);
}
