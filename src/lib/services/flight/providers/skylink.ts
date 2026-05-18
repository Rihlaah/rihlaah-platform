import 'server-only';

import { extractTimeHHMM, resolveAirportName } from '../normalize';

import type { FlightData, ProviderLookup } from '../types';

const SKYLINK_HOST = 'skylink-api.p.rapidapi.com';
const SKYLINK_BASE_URL = `https://${SKYLINK_HOST}/v3/flight_status`;
const LOG_BODY_LIMIT = 500;

interface RawAirline {
  name?: string;
  iata?: string;
  icao?: string;
}

interface RawEndpoint {
  airport?: string;
  airport_name?: string;
  scheduled_time?: string;
}

interface RawResponse {
  flight_number?: string;
  airline?: RawAirline | string;
  departure?: RawEndpoint;
  arrival?: RawEndpoint;
}

function getApiKey(): string {
  const key = process.env.SKYLINK_API_KEY;
  if (!key) {
    throw new Error('Missing SKYLINK_API_KEY');
  }
  return key;
}

function buildUrl(carrierCode: string, flightNum: string): string {
  return `${SKYLINK_BASE_URL}/${carrierCode}${flightNum}`;
}

function buildHeaders(): HeadersInit {
  return {
    'x-rapidapi-key': getApiKey(),
    'x-rapidapi-host': SKYLINK_HOST,
  };
}

function resolveAirlineLabel(raw: RawAirline | string | undefined, carrierCode: string): string {
  if (typeof raw === 'string' && raw.length > 0) {
    return raw;
  }
  if (raw && typeof raw === 'object' && raw.name) {
    return raw.name;
  }
  return carrierCode;
}

interface MapInput {
  raw: RawResponse;
  carrierCode: string;
  flightNum: string;
  direction: string;
}

function mapFlight({ raw, carrierCode, flightNum, direction }: MapInput): FlightData {
  return {
    flight_number: `${carrierCode}${flightNum}`,
    airline: resolveAirlineLabel(raw.airline, carrierCode),
    departure_airport: resolveAirportName(raw.departure?.airport),
    departure_time: extractTimeHHMM(raw.departure?.scheduled_time),
    arrival_airport: resolveAirportName(raw.arrival?.airport),
    arrival_time: extractTimeHHMM(raw.arrival?.scheduled_time),
    flight_type: 'direct',
    direction,
  };
}

function hasUsableData(raw: RawResponse): boolean {
  return Boolean(raw.departure?.airport || raw.arrival?.airport);
}

export const skylink: ProviderLookup = async ({ carrierCode, flightNum, direction }) => {
  const url = buildUrl(carrierCode, flightNum);
  console.warn(`[skylink] GET ${url}`);
  const response = await fetch(url, { headers: buildHeaders() });
  const bodyText = await response.text();
  console.warn(`[skylink] status=${response.status} body=${bodyText.slice(0, LOG_BODY_LIMIT)}`);
  if (!response.ok) {
    return null;
  }
  const payload = JSON.parse(bodyText) as RawResponse;
  if (!hasUsableData(payload)) {
    return null;
  }
  return mapFlight({ raw: payload, carrierCode, flightNum, direction });
};
