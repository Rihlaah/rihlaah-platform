// Turns typed flight numbers into the flights of a journey (card #853). A number without a result
// becomes a flight the organizer fills in by hand, never an error that stops the others.

import {
  airportLabel,
  matchAirlineIdByName,
  matchAirportIdByLabel,
} from '@/lib/utils/flight-options';
import { zonePatchForAirport, zonePatchFromLookup } from '@/lib/utils/flight-zones';

import {
  connectionDateOf,
  isFlightSegmentComplete,
  journeyOf,
  landingDateOf,
  parseFlightNumbers,
} from './flight-journey';
import { addDays } from './moment';
import { emptySegment } from './wizard-data';

import type { Direction, TripCreationData } from './wizard-data';
import type { FlightData } from '@/lib/services/flight/flight-lookup-service';
import type { Airline, Airport, FlightSegmentData } from '@/lib/types';

export interface FlightReferences {
  airports: Airport[];
  airlines: Airline[];
}

/** Null when the providers do not know the flight on that day. */
export type LookUpFlight = (flightNumber: string, date: string) => Promise<FlightData | null>;

// Providers return free text. An exact label match gives the reference id; without one the id stays
// empty for the organizer to pick, and the text is kept to show.
function segmentFromLookup(
  lookup: FlightData,
  { airports, airlines }: FlightReferences,
): Partial<FlightSegmentData> {
  const departureId = matchAirportIdByLabel(airports, lookup.departure_airport);
  const arrivalId = matchAirportIdByLabel(airports, lookup.arrival_airport);
  return {
    airline_id: matchAirlineIdByName(airlines, lookup.airline),
    departure_airport_id: departureId,
    arrival_airport_id: arrivalId,
    ...zonePatchFromLookup({
      lookup,
      departureAirport: airports.find((airport) => airport.id === departureId),
      arrivalAirport: airports.find((airport) => airport.id === arrivalId),
    }),
    airline: lookup.airline || '',
    departure_airport: lookup.departure_airport || '',
    arrival_airport: lookup.arrival_airport || '',
    departure_time: lookup.departure_time || '',
    arrival_time: lookup.arrival_time || '',
  };
}

interface JourneyLookup {
  numbers: string[];
  /** The day the journey leaves. */
  date: string;
  /** The flights as they are; one that was filled in by hand survives a failed lookup. */
  current: FlightSegmentData[];
  references: FlightReferences;
  lookUp: LookUpFlight;
}

interface FoundFlight {
  lookup: FlightData;
  date: string;
}

/** A connecting flight that leaves before the group has landed is the one of the next day. */
async function findConnection(
  number: string,
  previous: FlightSegmentData,
  { lookUp, date }: JourneyLookup,
): Promise<FoundFlight | null> {
  const landingDate = landingDateOf(previous, date);
  const sameDay = await lookUp(number, landingDate);
  const isCatchable =
    sameDay &&
    connectionDateOf(previous, { departure_time: sameDay.departure_time ?? '' }, date) ===
      landingDate;
  if (isCatchable) {
    return { lookup: sameDay, date: landingDate };
  }
  const nextDate = addDays(landingDate, 1);
  const lookup = (await lookUp(number, nextDate)) ?? sameDay;
  return lookup ? { lookup, date: nextDate } : null;
}

async function findFirst(
  number: string,
  { lookUp, date }: JourneyLookup,
): Promise<FoundFlight | null> {
  const lookup = await lookUp(number, date);
  return lookup ? { lookup, date } : null;
}

function handFilled(
  number: string,
  previous: FlightSegmentData | undefined,
  { current, date }: JourneyLookup,
): FlightSegmentData {
  const known = current.find(
    (segment) => parseFlightNumbers(segment.flight_number)[0] === number && segment.departure_time,
  );
  if (known) {
    return known;
  }
  return emptySegment({
    flight_number: number,
    flight_date: previous ? landingDateOf(previous, date) : date,
    departure_airport_id: previous?.arrival_airport_id ?? '',
    departure_airport: previous?.arrival_airport ?? '',
    departure_time_zone: previous?.arrival_time_zone,
  });
}

export interface JourneyResult {
  segments: FlightSegmentData[];
  /** Flight numbers without a result. */
  notFound: string[];
}

export async function lookUpJourney(journey: JourneyLookup): Promise<JourneyResult> {
  const segments: FlightSegmentData[] = [];
  const notFound: string[] = [];
  for (const number of journey.numbers) {
    const previous = segments.at(-1);
    const found = previous
      ? await findConnection(number, previous, journey)
      : await findFirst(number, journey);
    if (found) {
      const fields = segmentFromLookup(found.lookup, journey.references);
      segments.push(emptySegment({ ...fields, flight_number: number, flight_date: found.date }));
    } else {
      segments.push(handFilled(number, previous, journey));
      notFound.push(number);
    }
  }
  return { segments, notFound };
}

/** The flights the organizer still has to complete by hand. */
export function incompleteFlights(journey: FlightSegmentData[]): number[] {
  return journey.flatMap((segment, index) => (isFlightSegmentComplete(segment) ? [] : [index]));
}

export type AirportEnd = 'departure' | 'arrival';

/** The id is saved; the label is what the schedule and the transport route names show. */
export function airportPatch(
  end: AirportEnd,
  airportId: string,
  airports: Airport[],
): Partial<FlightSegmentData> {
  const selected = airports.find((airport) => airport.id === airportId);
  return {
    [`${end}_airport_id`]: airportId,
    [`${end}_airport`]: selected ? airportLabel(selected) : '',
    ...zonePatchForAirport(end, selected),
  };
}

export function withJourney(
  data: TripCreationData,
  direction: Direction,
  segments: FlightSegmentData[],
): TripCreationData {
  return direction === 'heen'
    ? { ...data, heenvlucht: segments }
    : { ...data, terugvlucht: segments };
}

/** Typed numbers follow the flights after an edit, so they do not look as if still to be fetched. */
export function withNumbersOfJourney(
  data: TripCreationData,
  direction: Direction,
): TripCreationData {
  const numbers = journeyOf(data, direction)
    .map((segment) => segment.flight_number)
    .filter(Boolean)
    .join(', ');
  return { ...data, flight_numbers: { ...data.flight_numbers, [direction]: numbers } };
}
