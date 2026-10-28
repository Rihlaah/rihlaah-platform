import 'server-only';

import { resolveAirlineName, resolveAirportName } from '../normalize';

import type { FlightData, ProviderLookup } from '../types';

const FLIGHTSTATS_BASE_URL = 'https://www.flightstats.com/v2/api-next/flight-tracker';
const BROWSER_USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const DATE_RADIX = 10;

interface FlightStatsScheduledTime {
  time24?: string;
}

interface FlightStatsAirportTimes {
  scheduled?: FlightStatsScheduledTime;
}

interface FlightStatsAirport {
  iata?: string;
  name?: string;
  date?: string;
  times?: FlightStatsAirportTimes;
}

interface FlightStatsCarrier {
  name?: string;
  fs?: string;
}

interface FlightStatsTicketHeader {
  carrier?: FlightStatsCarrier;
  flightNumber?: string;
}

interface FlightStatsData {
  flightId?: number;
  departureAirport?: FlightStatsAirport;
  arrivalAirport?: FlightStatsAirport;
  ticketHeader?: FlightStatsTicketHeader;
}

interface FlightStatsResponse {
  data?: FlightStatsData;
}

function buildUrl(carrierCode: string, flightNum: string, date: string): string {
  const [yearPart, monthPart, dayPart] = date.split('-');
  const year = parseInt(yearPart, DATE_RADIX);
  const month = parseInt(monthPart, DATE_RADIX);
  const day = parseInt(dayPart, DATE_RADIX);
  return `${FLIGHTSTATS_BASE_URL}/${carrierCode}/${flightNum}/${year}/${month}/${day}`;
}

function hasValidAirport(airport: FlightStatsAirport | undefined): boolean {
  return Boolean(airport?.iata) && Boolean(airport?.times?.scheduled?.time24);
}

function hasRequiredFields(data: FlightStatsData | undefined): data is FlightStatsData {
  if (typeof data?.flightId !== 'number') {
    return false;
  }
  return hasValidAirport(data?.departureAirport) && hasValidAirport(data?.arrivalAirport);
}

function matchesRequestedDate(data: FlightStatsData, date: string): boolean {
  return (data.departureAirport?.date ?? '').startsWith(date);
}

function resolveAirportLabel(airport: FlightStatsAirport | undefined): string {
  const iata = airport?.iata;
  const resolved = resolveAirportName(iata);
  if (resolved !== 'Onbekend' && resolved !== iata) {
    return resolved;
  }
  return airport?.name ?? resolved;
}

function resolveAirlineLabel(
  carrierCode: string,
  ticketHeader: FlightStatsTicketHeader | undefined,
): string {
  const resolved = resolveAirlineName(carrierCode);
  if (resolved !== carrierCode) {
    return resolved;
  }
  return ticketHeader?.carrier?.name ?? resolved;
}

interface MapInput {
  data: FlightStatsData;
  carrierCode: string;
  flightNum: string;
  direction: string;
}

function mapFlight({ data, carrierCode, flightNum, direction }: MapInput): FlightData {
  return {
    flight_number: `${carrierCode}${flightNum}`,
    airline: resolveAirlineLabel(carrierCode, data.ticketHeader),
    departure_airport: resolveAirportLabel(data.departureAirport),
    departure_time: data.departureAirport?.times?.scheduled?.time24 ?? 'Onbekend',
    arrival_airport: resolveAirportLabel(data.arrivalAirport),
    arrival_time: data.arrivalAirport?.times?.scheduled?.time24 ?? 'Onbekend',
    flight_type: 'direct',
    direction,
  };
}

export const flightstats: ProviderLookup = async ({ carrierCode, flightNum, date, direction }) => {
  const url = buildUrl(carrierCode, flightNum, date);
  try {
    const response = await fetch(url, {
      headers: { 'user-agent': BROWSER_USER_AGENT, accept: 'application/json' },
    });
    if (!response.ok) {
      return null;
    }
    const body = (await response.json()) as FlightStatsResponse;
    if (!hasRequiredFields(body.data) || !matchesRequestedDate(body.data, date)) {
      return null;
    }
    return mapFlight({ data: body.data, carrierCode, flightNum, direction });
  } catch {
    return null;
  }
};
