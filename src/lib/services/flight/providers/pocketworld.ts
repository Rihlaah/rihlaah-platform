import 'server-only';

import { resolveAirlineName, resolveAirportName } from '../normalize';

import type { FlightData, ProviderLookup } from '../types';

const POCKETWORLD_FLIGHTS_URL = 'https://pocketworld.org/api/flights';
const UNKNOWN_TIME = 'Onbekend';

interface RawLiveFlight {
  callsign?: string;
  flight_iata?: string;
  flight_icao?: string;
  origin_iata?: string;
  destination_iata?: string;
  departure_iata?: string;
  arrival_iata?: string;
}

interface RawResponse {
  flights?: RawLiveFlight[];
  data?: RawLiveFlight[];
}

function normalizeFlightCode(value: string | undefined): string {
  return (value ?? '').replace(/\s+/g, '').toUpperCase();
}

function matchesFlight(raw: RawLiveFlight, expected: string): boolean {
  return (
    normalizeFlightCode(raw.flight_iata) === expected ||
    normalizeFlightCode(raw.callsign) === expected ||
    normalizeFlightCode(raw.flight_icao) === expected
  );
}

function extractFlights(payload: RawResponse): RawLiveFlight[] {
  if (Array.isArray(payload)) {
    return payload as RawLiveFlight[];
  }
  return payload.flights ?? payload.data ?? [];
}

function pickDepartureIata(raw: RawLiveFlight): string | undefined {
  return raw.origin_iata ?? raw.departure_iata;
}

function pickArrivalIata(raw: RawLiveFlight): string | undefined {
  return raw.destination_iata ?? raw.arrival_iata;
}

interface MapInput {
  raw: RawLiveFlight;
  carrierCode: string;
  flightNum: string;
  direction: string;
}

function mapFlight({ raw, carrierCode, flightNum, direction }: MapInput): FlightData {
  return {
    flight_number: `${carrierCode}${flightNum}`,
    airline: resolveAirlineName(carrierCode),
    departure_airport: resolveAirportName(pickDepartureIata(raw)),
    departure_time: UNKNOWN_TIME,
    arrival_airport: resolveAirportName(pickArrivalIata(raw)),
    arrival_time: UNKNOWN_TIME,
    flight_type: 'direct',
    direction,
  };
}

export const pocketworld: ProviderLookup = async ({ carrierCode, flightNum, direction }) => {
  const response = await fetch(POCKETWORLD_FLIGHTS_URL);
  if (!response.ok) {
    return null;
  }
  const payload = (await response.json()) as RawResponse;
  const expected = `${carrierCode}${flightNum}`.toUpperCase();
  const match = extractFlights(payload).find((flight) => matchesFlight(flight, expected));
  if (!match) {
    return null;
  }
  return mapFlight({ raw: match, carrierCode, flightNum, direction });
};
