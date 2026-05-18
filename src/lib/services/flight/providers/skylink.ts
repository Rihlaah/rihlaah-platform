import 'server-only';

import { extractTimeHHMM, resolveAirlineName, resolveAirportName } from '../normalize';

import type { FlightData, ProviderLookup } from '../types';

const SKYLINK_BASE_URL = 'https://api.skylinkapi.com/v1/flights/schedule';

interface RawFlight {
  departure?: { airport_iata?: string; scheduled_time?: string };
  arrival?: { airport_iata?: string; scheduled_time?: string };
}

interface RawResponse {
  flights?: RawFlight[];
}

function getApiKey(): string {
  const key = process.env.SKYLINK_API_KEY;
  if (!key) {
    throw new Error('Missing SKYLINK_API_KEY');
  }
  return key;
}

function buildUrl(carrierCode: string, flightNum: string, date: string): string {
  const params = new URLSearchParams({
    carrier: carrierCode,
    flight_number: flightNum,
    date,
  });
  return `${SKYLINK_BASE_URL}?${params.toString()}`;
}

function mapFlight(
  raw: RawFlight,
  carrierCode: string,
  flightNum: string,
  direction: string,
): FlightData {
  return {
    flight_number: `${carrierCode}${flightNum}`,
    airline: resolveAirlineName(carrierCode),
    departure_airport: resolveAirportName(raw.departure?.airport_iata),
    departure_time: extractTimeHHMM(raw.departure?.scheduled_time),
    arrival_airport: resolveAirportName(raw.arrival?.airport_iata),
    arrival_time: extractTimeHHMM(raw.arrival?.scheduled_time),
    flight_type: 'direct',
    direction,
  };
}

export const skylink: ProviderLookup = async ({ carrierCode, flightNum, date, direction }) => {
  const response = await fetch(buildUrl(carrierCode, flightNum, date), {
    headers: { Authorization: `Bearer ${getApiKey()}` },
  });
  if (!response.ok) {
    return null;
  }
  const payload = (await response.json()) as RawResponse;
  const flight = payload.flights?.[0];
  if (!flight) {
    return null;
  }
  return mapFlight(flight, carrierCode, flightNum, direction);
};
