import 'server-only';

import { resolveAirlineName, resolveAirportName } from '../normalize';

import type { FlightData, ProviderLookup } from '../types';

const FLIGHTAWARE_BASE_URL = 'https://www.flightaware.com/live/flight';
const BROWSER_USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const BOOTSTRAP_REGEX = /trackpollBootstrap\s*=\s*(\{[\s\S]*?\});/;
const UNIX_MS_MULTIPLIER = 1000;
const TZ_PREFIX = ':';

interface FlightAwareAirport {
  iata?: string;
  altIdent?: string;
  friendlyName?: string;
  TZ?: string;
}

interface FlightAwareTimes {
  scheduled?: number | null;
  estimated?: number | null;
  actual?: number | null;
}

interface FlightAwareFlight {
  origin?: FlightAwareAirport;
  destination?: FlightAwareAirport;
  gateDepartureTimes?: FlightAwareTimes;
  gateArrivalTimes?: FlightAwareTimes;
  takeoffTimes?: FlightAwareTimes;
  landingTimes?: FlightAwareTimes;
}

interface FlightAwareActivity {
  activityLog?: { flights?: FlightAwareFlight[] };
}

interface FlightAwareBootstrap {
  flights?: Record<string, FlightAwareActivity>;
}

function buildUrl(carrierCode: string, flightNum: string, date: string): string {
  const yyyymmdd = date.replace(/-/g, '');
  return `${FLIGHTAWARE_BASE_URL}/${carrierCode}${flightNum}/history/${yyyymmdd}`;
}

function extractBootstrapJson(html: string): FlightAwareBootstrap | null {
  const match = html.match(BOOTSTRAP_REGEX);
  if (!match) {
    return null;
  }
  try {
    return JSON.parse(match[1]) as FlightAwareBootstrap;
  } catch (error) {
    console.error('[flightaware] failed to parse bootstrap json:', error);
    return null;
  }
}

function pickFirstFlight(bootstrap: FlightAwareBootstrap): FlightAwareFlight | null {
  const flightsMap = bootstrap.flights ?? {};
  const firstKey = Object.keys(flightsMap)[0];
  if (!firstKey) {
    return null;
  }
  const entries = flightsMap[firstKey]?.activityLog?.flights ?? [];
  return entries[0] ?? null;
}

function pickScheduled(times: FlightAwareTimes | undefined): number | null {
  return times?.scheduled ?? times?.estimated ?? times?.actual ?? null;
}

function stripTimeZonePrefix(tz: string | undefined): string | undefined {
  if (!tz) {
    return undefined;
  }
  return tz.startsWith(TZ_PREFIX) ? tz.slice(1) : tz;
}

function formatTimeInZone(unixSeconds: number | null, timeZone: string | undefined): string {
  if (!unixSeconds || !timeZone) {
    return 'Onbekend';
  }
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(unixSeconds * UNIX_MS_MULTIPLIER));
  } catch (error) {
    console.error('[flightaware] failed to format time:', error);
    return 'Onbekend';
  }
}

function resolveAirportLabel(airport: FlightAwareAirport | undefined): string {
  const iata = airport?.iata ?? airport?.altIdent;
  const resolved = resolveAirportName(iata);
  if (resolved !== 'Onbekend' && resolved !== iata) {
    return resolved;
  }
  return airport?.friendlyName ?? resolved;
}

interface MapInput {
  flight: FlightAwareFlight;
  carrierCode: string;
  flightNum: string;
  direction: string;
}

function mapFlight({ flight, carrierCode, flightNum, direction }: MapInput): FlightData {
  const departureTz = stripTimeZonePrefix(flight.origin?.TZ);
  const arrivalTz = stripTimeZonePrefix(flight.destination?.TZ);
  return {
    flight_number: `${carrierCode}${flightNum}`,
    airline: resolveAirlineName(carrierCode),
    departure_airport: resolveAirportLabel(flight.origin),
    departure_time: formatTimeInZone(pickScheduled(flight.gateDepartureTimes), departureTz),
    arrival_airport: resolveAirportLabel(flight.destination),
    arrival_time: formatTimeInZone(pickScheduled(flight.gateArrivalTimes), arrivalTz),
    flight_type: 'direct',
    direction,
  };
}

export const flightaware: ProviderLookup = async ({ carrierCode, flightNum, date, direction }) => {
  const url = buildUrl(carrierCode, flightNum, date);
  console.warn(`[flightaware] GET ${url}`);
  try {
    const response = await fetch(url, { headers: { 'user-agent': BROWSER_USER_AGENT } });
    console.warn(`[flightaware] status=${response.status}`);
    if (!response.ok) {
      return null;
    }
    const html = await response.text();
    const bootstrap = extractBootstrapJson(html);
    if (!bootstrap) {
      console.warn('[flightaware] bootstrap not found in html');
      return null;
    }
    const flight = pickFirstFlight(bootstrap);
    if (!flight || !flight.origin?.iata || !flight.destination?.iata) {
      console.warn('[flightaware] no usable flight entry');
      return null;
    }
    return mapFlight({ flight, carrierCode, flightNum, direction });
  } catch (error) {
    console.error('[flightaware] fetch/parse failed:', error);
    return null;
  }
};
