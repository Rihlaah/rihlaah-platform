import 'server-only';

import { isStorableTimeZone } from '@/lib/utils/time-zone/storable-time-zone';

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
  } catch {
    return null;
  }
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

function localDateString(unixSeconds: number, timeZone: string): string | null {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(unixSeconds * UNIX_MS_MULTIPLIER));
  } catch {
    return null;
  }
}

function matchesRequestedDate(flight: FlightAwareFlight, date: string): boolean {
  const timeZone = stripTimeZonePrefix(flight.origin?.TZ);
  const scheduled = pickScheduled(flight.gateDepartureTimes);
  if (!timeZone || !scheduled) {
    return false;
  }
  return localDateString(scheduled, timeZone) === date;
}

function pickFlightForDate(
  bootstrap: FlightAwareBootstrap,
  date: string,
): FlightAwareFlight | null {
  const flightsMap = bootstrap.flights ?? {};
  const firstKey = Object.keys(flightsMap)[0];
  if (!firstKey) {
    return null;
  }
  const entries = flightsMap[firstKey]?.activityLog?.flights ?? [];
  return entries.find((flight) => matchesRequestedDate(flight, date)) ?? null;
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
  } catch {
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

// The zones are only sent along when the provider reported a name the server
// would store, so a lookup never hands the form a zone the save would refuse.
function zoneFields(zones: {
  departure_time_zone: string | undefined;
  arrival_time_zone: string | undefined;
}): Pick<FlightData, 'departure_time_zone' | 'arrival_time_zone'> {
  return {
    ...(isStorableTimeZone(zones.departure_time_zone)
      ? { departure_time_zone: zones.departure_time_zone }
      : {}),
    ...(isStorableTimeZone(zones.arrival_time_zone)
      ? { arrival_time_zone: zones.arrival_time_zone }
      : {}),
  };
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
    ...zoneFields({ departure_time_zone: departureTz, arrival_time_zone: arrivalTz }),
    flight_type: 'direct',
    direction,
  };
}

export const flightaware: ProviderLookup = async ({ carrierCode, flightNum, date, direction }) => {
  const url = buildUrl(carrierCode, flightNum, date);
  try {
    const response = await fetch(url, { headers: { 'user-agent': BROWSER_USER_AGENT } });
    if (!response.ok) {
      return null;
    }
    const html = await response.text();
    const bootstrap = extractBootstrapJson(html);
    if (!bootstrap) {
      return null;
    }
    const flight = pickFlightForDate(bootstrap, date);
    if (!flight || !flight.origin?.iata || !flight.destination?.iata) {
      return null;
    }
    return mapFlight({ flight, carrierCode, flightNum, direction });
  } catch {
    return null;
  }
};
