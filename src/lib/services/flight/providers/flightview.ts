import 'server-only';

import { extractTimeHHMM, resolveAirlineName, resolveAirportName } from '../normalize';

import type { FlightData, ProviderLookup } from '../types';

const FLIGHTVIEW_BASE_URL = 'https://app-api.flightview.com/api/v2/flight';
const FLIGHTVIEW_ORIGIN = 'https://www.flightview.com';
const BROWSER_USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const AIRLINE_TITLE_REGEX = /^(.+?)\s*\([A-Z0-9]{2}\)/;

interface FlightViewAirportInfo {
  airportCode?: string;
  airportCity?: string;
  airport?: string;
}

interface FlightViewDeparture extends FlightViewAirportInfo {
  departureDateTime?: string;
}

interface FlightViewArrival extends FlightViewAirportInfo {
  arrivalDateTime?: string;
}

interface FlightViewTitles {
  main?: string | null;
}

interface FlightViewFlight {
  departure?: FlightViewDeparture;
  arrival?: FlightViewArrival;
  titles?: FlightViewTitles;
}

interface FlightViewResponse {
  flight?: FlightViewFlight | null;
  emptyResults?: boolean;
}

function buildUrl(carrierCode: string, flightNum: string, date: string): string {
  return `${FLIGHTVIEW_BASE_URL}/${carrierCode}/${flightNum}?departureDate=${date}`;
}

function buildHeaders(): HeadersInit {
  return {
    'user-agent': BROWSER_USER_AGENT,
    accept: '*/*',
    'accept-language': 'en-GB',
    origin: FLIGHTVIEW_ORIGIN,
    referer: `${FLIGHTVIEW_ORIGIN}/`,
  };
}

function hasAirportAndTime(airportCode: string | undefined, dateTime: string | undefined): boolean {
  return Boolean(airportCode) && Boolean(dateTime);
}

function hasRequiredFields(
  flight: FlightViewFlight | null | undefined,
): flight is FlightViewFlight {
  if (!flight) {
    return false;
  }
  return (
    hasAirportAndTime(flight.departure?.airportCode, flight.departure?.departureDateTime) &&
    hasAirportAndTime(flight.arrival?.airportCode, flight.arrival?.arrivalDateTime)
  );
}

function matchesRequestedDate(flight: FlightViewFlight, date: string): boolean {
  return (flight.departure?.departureDateTime ?? '').startsWith(date);
}

function buildCityAirportFallback(info: FlightViewAirportInfo | undefined): string | undefined {
  const city = info?.airportCity;
  const airport = info?.airport;
  if (city && airport) {
    return `${city} - ${airport}`;
  }
  return city ?? airport;
}

function resolveAirportLabel(info: FlightViewAirportInfo | undefined): string {
  const code = info?.airportCode;
  const resolved = resolveAirportName(code);
  if (resolved !== 'Onbekend' && resolved !== code) {
    return resolved;
  }
  return buildCityAirportFallback(info) ?? resolved;
}

function parseAirlineFromTitle(titleMain: string | null | undefined): string | undefined {
  const match = titleMain?.match(AIRLINE_TITLE_REGEX);
  return match?.[1]?.trim();
}

function resolveAirlineLabel(carrierCode: string, titles: FlightViewTitles | undefined): string {
  const resolved = resolveAirlineName(carrierCode);
  if (resolved !== carrierCode) {
    return resolved;
  }
  return parseAirlineFromTitle(titles?.main) ?? resolved;
}

interface MapInput {
  flight: FlightViewFlight;
  carrierCode: string;
  flightNum: string;
  direction: string;
}

function mapFlight({ flight, carrierCode, flightNum, direction }: MapInput): FlightData {
  return {
    flight_number: `${carrierCode}${flightNum}`,
    airline: resolveAirlineLabel(carrierCode, flight.titles),
    departure_airport: resolveAirportLabel(flight.departure),
    departure_time: extractTimeHHMM(flight.departure?.departureDateTime),
    arrival_airport: resolveAirportLabel(flight.arrival),
    arrival_time: extractTimeHHMM(flight.arrival?.arrivalDateTime),
    flight_type: 'direct',
    direction,
  };
}

export const flightview: ProviderLookup = async ({ carrierCode, flightNum, date, direction }) => {
  const url = buildUrl(carrierCode, flightNum, date);
  try {
    const response = await fetch(url, { headers: buildHeaders() });
    if (!response.ok) {
      return null;
    }
    const body = (await response.json()) as FlightViewResponse;
    if (body.emptyResults || !hasRequiredFields(body.flight)) {
      return null;
    }
    if (!matchesRequestedDate(body.flight, date)) {
      return null;
    }
    return mapFlight({ flight: body.flight, carrierCode, flightNum, direction });
  } catch {
    return null;
  }
};
