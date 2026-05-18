import 'server-only';

import { resolveAirlineName, resolveAirportName } from '../normalize';

import type { FlightData, ProviderLookup } from '../types';

const SKYLINK_HOST = 'skylink-api.p.rapidapi.com';
const SKYLINK_BASE_URL = `https://${SKYLINK_HOST}/v3/flight_status`;

interface RawEndpoint {
  airport?: string;
  scheduled_time?: string;
  scheduled_date?: string;
}

interface RawResponse {
  flight_number?: string;
  airline?: string;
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
    'X-RapidAPI-Key': getApiKey(),
    'X-RapidAPI-Host': SKYLINK_HOST,
  };
}

const HHMM_LENGTH = 5;

function normalizeTime(value: string | undefined): string {
  if (!value) {
    return 'Onbekend';
  }
  const trimmed = value.trim();
  return /^\d{2}:\d{2}/.test(trimmed) ? trimmed.substring(0, HHMM_LENGTH) : 'Onbekend';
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
    airline: raw.airline ?? resolveAirlineName(carrierCode),
    departure_airport: resolveAirportName(raw.departure?.airport),
    departure_time: normalizeTime(raw.departure?.scheduled_time),
    arrival_airport: resolveAirportName(raw.arrival?.airport),
    arrival_time: normalizeTime(raw.arrival?.scheduled_time),
    flight_type: 'direct',
    direction,
  };
}

function hasUsableData(raw: RawResponse): boolean {
  return Boolean(raw.departure?.airport || raw.arrival?.airport);
}

export const skylink: ProviderLookup = async ({ carrierCode, flightNum, direction }) => {
  const response = await fetch(buildUrl(carrierCode, flightNum), { headers: buildHeaders() });
  if (!response.ok) {
    return null;
  }
  const payload = (await response.json()) as RawResponse;
  if (!hasUsableData(payload)) {
    return null;
  }
  return mapFlight({ raw: payload, carrierCode, flightNum, direction });
};
