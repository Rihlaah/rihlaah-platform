// Zones of a flight in the forms (card #681): what an airport pick or a
// lookup puts on a segment, and which zones go to the server on save.

import { isStorableTimeZone } from './time-zone/storable-time-zone';

type FlightEnd = 'departure' | 'arrival';

/** The zone fields of a flight segment; '' / null / undefined all mean "unknown". */
export interface FlightZones {
  departure_time_zone?: string | null;
  arrival_time_zone?: string | null;
}

interface AirportZone {
  time_zone?: string | null;
}

function storableOrNull(zone: string | null | undefined): string | null {
  return isStorableTimeZone(zone) ? zone : null;
}

/**
 * Patch for a segment when an airport is picked for one end: that airport's
 * zone, or null so the zone of the previous airport does not stay behind.
 */
export function zonePatchForAirport(end: FlightEnd, airport: AirportZone | undefined): FlightZones {
  return { [`${end}_time_zone`]: storableOrNull(airport?.time_zone) };
}

/**
 * Zone fields for the save payload: only a zone the server would store. An
 * unknown zone is omitted (never sent as null), so the server fills it from
 * the airport.
 */
export function flightZonePayload(flight: FlightZones): {
  departure_time_zone?: string;
  arrival_time_zone?: string;
} {
  const departure = storableOrNull(flight.departure_time_zone);
  const arrival = storableOrNull(flight.arrival_time_zone);
  return {
    ...(departure ? { departure_time_zone: departure } : {}),
    ...(arrival ? { arrival_time_zone: arrival } : {}),
  };
}

interface LookupZonesInput {
  lookup: FlightZones;
  departureAirport: AirportZone | undefined;
  arrivalAirport: AirportZone | undefined;
}

/** Segment zones after a lookup: the provider's zone wins, else the matched airport's. */
export function zonePatchFromLookup(input: LookupZonesInput): {
  departure_time_zone: string | null;
  arrival_time_zone: string | null;
} {
  const { lookup, departureAirport, arrivalAirport } = input;
  return {
    departure_time_zone:
      storableOrNull(lookup.departure_time_zone) ?? storableOrNull(departureAirport?.time_zone),
    arrival_time_zone:
      storableOrNull(lookup.arrival_time_zone) ?? storableOrNull(arrivalAirport?.time_zone),
  };
}
