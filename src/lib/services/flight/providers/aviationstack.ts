import 'server-only';

import { extractTimeHHMM, resolveAirlineName, resolveAirportName } from '../normalize';

import type { FlightData, ProviderLookup } from '../types';

const AVIATIONSTACK_BASE_URL = 'https://api.aviationstack.com/v1/flights';
const LOG_BODY_LIMIT = 500;

interface RawFlight {
  flight?: { iata?: string; number?: string };
  airline?: { iata?: string };
  departure?: { iata?: string; scheduled?: string };
  arrival?: { iata?: string; scheduled?: string };
}

interface RawResponse {
  data?: RawFlight[];
}

function getApiKey(): string {
  const key = process.env.AVIATIONSTACK_API_KEY;
  if (!key) {
    throw new Error('Missing AVIATIONSTACK_API_KEY');
  }
  return key;
}

function buildUrl(carrierCode: string, flightNum: string): string {
  const params = new URLSearchParams({
    access_key: getApiKey(),
    flight_iata: `${carrierCode}${flightNum}`,
    limit: '1',
  });
  return `${AVIATIONSTACK_BASE_URL}?${params.toString()}`;
}

function pickMatchingFlight(flights: RawFlight[], carrierCode: string): RawFlight | undefined {
  const expectedAirline = carrierCode.toUpperCase();
  return flights.find((flight) => (flight.airline?.iata ?? '').toUpperCase() === expectedAirline);
}

interface MapInput {
  raw: RawFlight;
  carrierCode: string;
  flightNum: string;
  direction: string;
}

function mapFlight({ raw, carrierCode, flightNum, direction }: MapInput): FlightData {
  return {
    flight_number: `${carrierCode}${flightNum}`,
    airline: resolveAirlineName(carrierCode),
    departure_airport: resolveAirportName(raw.departure?.iata),
    departure_time: extractTimeHHMM(raw.departure?.scheduled),
    arrival_airport: resolveAirportName(raw.arrival?.iata),
    arrival_time: extractTimeHHMM(raw.arrival?.scheduled),
    flight_type: 'direct',
    direction,
  };
}

function redactKey(url: string): string {
  return url.replace(/access_key=[^&]+/, 'access_key=REDACTED');
}

interface RawError {
  error?: { code?: string; message?: string };
}

export const aviationstack: ProviderLookup = async ({ carrierCode, flightNum, direction }) => {
  const url = buildUrl(carrierCode, flightNum);
  console.warn(`[aviationstack] GET ${redactKey(url)}`);
  const response = await fetch(url);
  const bodyText = await response.text();
  console.warn(
    `[aviationstack] status=${response.status} body=${bodyText.slice(0, LOG_BODY_LIMIT)}`,
  );
  if (!response.ok) {
    return null;
  }
  const payload = JSON.parse(bodyText) as RawResponse & RawError;
  if (payload.error) {
    return null;
  }
  const flights = payload.data ?? [];
  if (flights.length === 0) {
    return null;
  }
  const match = pickMatchingFlight(flights, carrierCode) ?? flights[0];
  return mapFlight({ raw: match, carrierCode, flightNum, direction });
};
