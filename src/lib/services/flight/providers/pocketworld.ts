import 'server-only';

import { resolveAirlineName, resolveAirportName } from '../normalize';

import type { FlightData, ProviderLookup } from '../types';

const POCKETWORLD_FLIGHTS_URL = 'https://pocketworld.org/api/flights';
const UNKNOWN_TIME = 'Onbekend';

const IATA_TO_ICAO_AIRLINE: Record<string, string> = {
  KL: 'KLM',
  SV: 'SVA',
  QR: 'QTR',
  EK: 'UAE',
  XY: 'KNE',
  HV: 'TRA',
  TK: 'THY',
  LH: 'DLH',
  BA: 'BAW',
  AF: 'AFR',
};

interface RawLiveFlight {
  callsign?: string;
  origin?: string;
  destination?: string;
  airline?: string;
}

interface RawResponse {
  flights?: RawLiveFlight[];
}

function normalize(value: string | undefined): string {
  return (value ?? '').replace(/\s+/g, '').toUpperCase();
}

function buildExpectedCallsigns(carrierCode: string, flightNum: string): string[] {
  const icao = IATA_TO_ICAO_AIRLINE[carrierCode.toUpperCase()];
  const candidates = [`${carrierCode}${flightNum}`];
  if (icao) {
    candidates.push(`${icao}${flightNum}`);
  }
  return candidates.map(normalize);
}

function matchesByCallsign(raw: RawLiveFlight, expected: string[]): boolean {
  return expected.includes(normalize(raw.callsign));
}

function matchesByAirlinePlusNumber(
  raw: RawLiveFlight,
  carrierCode: string,
  flightNum: string,
): boolean {
  const icao = IATA_TO_ICAO_AIRLINE[carrierCode.toUpperCase()];
  if (!icao || normalize(raw.airline) !== icao) {
    return false;
  }
  return normalize(raw.callsign).endsWith(flightNum);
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
    departure_airport: resolveAirportName(raw.origin),
    departure_time: UNKNOWN_TIME,
    arrival_airport: resolveAirportName(raw.destination),
    arrival_time: UNKNOWN_TIME,
    flight_type: 'direct',
    direction,
  };
}

function findFlight(
  flights: RawLiveFlight[],
  carrierCode: string,
  flightNum: string,
): RawLiveFlight | undefined {
  const expected = buildExpectedCallsigns(carrierCode, flightNum);
  return (
    flights.find((flight) => matchesByCallsign(flight, expected)) ??
    flights.find((flight) => matchesByAirlinePlusNumber(flight, carrierCode, flightNum))
  );
}

export const pocketworld: ProviderLookup = async ({ carrierCode, flightNum, direction }) => {
  console.warn(`[pocketworld] GET ${POCKETWORLD_FLIGHTS_URL}`);
  const response = await fetch(POCKETWORLD_FLIGHTS_URL);
  console.warn(`[pocketworld] status=${response.status}`);
  if (!response.ok) {
    return null;
  }
  const payload = (await response.json()) as RawResponse;
  const flights = payload.flights ?? [];
  console.warn(`[pocketworld] received ${flights.length} live flights`);
  const match = findFlight(flights, carrierCode, flightNum);
  if (!match) {
    return null;
  }
  console.warn(`[pocketworld] match=${JSON.stringify(match)}`);
  return mapFlight({ raw: match, carrierCode, flightNum, direction });
};
