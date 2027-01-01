import { calculateNights } from '@/lib/utils/date-utils';
import { hotelNightStart } from '@/lib/utils/hotel-night';

import type {
  SiteActivityRow,
  SiteFlightRow,
  SiteItineraryRows,
  SiteTransportRow,
} from '@/lib/repositories/sites/site-itinerary-repository';
import type { SiteAccommodationRow } from '@/lib/repositories/sites/site-trip-repository';

// Card #756: the public schedule of a trip; reference ids and internal
// columns never leave the platform.

const OUTBOUND_TYPES = ['heen', 'heenreis'];
const RETURN_TYPES = ['terug', 'terugreis'];

export function directionOf(flightType: string): 'outbound' | 'return' | null {
  const normalized = (flightType ?? '').toLowerCase().trim();
  if (OUTBOUND_TYPES.includes(normalized)) {
    return 'outbound';
  }
  return RETURN_TYPES.includes(normalized) ? 'return' : null;
}

function orNull<Value>(value: Value | null | undefined): Value | null {
  return value ?? null;
}

function departureOf(flight: SiteFlightRow) {
  return {
    departure_date: orNull(flight.departure_date),
    departure_time: orNull(flight.departure_time),
    departure_time_zone: orNull(flight.departure_time_zone),
    departure_airport: orNull(flight.departure_airport),
    departure_city: orNull(flight.departure_airport_ref?.city),
    departure_iata: orNull(flight.departure_airport_ref?.iata_code),
  };
}

function arrivalOf(flight: SiteFlightRow) {
  return {
    arrival_time: orNull(flight.arrival_time),
    arrival_time_zone: orNull(flight.arrival_time_zone),
    arrival_airport: orNull(flight.arrival_airport),
    arrival_city: orNull(flight.arrival_airport_ref?.city),
    arrival_iata: orNull(flight.arrival_airport_ref?.iata_code),
  };
}

function toSiteFlight(flight: SiteFlightRow) {
  const direction = directionOf(flight.flight_type);
  if (!direction) {
    return null;
  }
  return {
    direction,
    leg_order: orNull(flight.leg_order),
    connection_type: orNull(flight.connection_type),
    airline: orNull(flight.airline),
    airline_iata: orNull(flight.airline_ref?.iata_code),
    airline_image_url: orNull(flight.airline_ref?.image_url),
    flight_number: orNull(flight.flight_number),
    ...departureOf(flight),
    ...arrivalOf(flight),
  };
}

function toSiteTransport(transport: SiteTransportRow) {
  return {
    route_name: transport.route_name ?? null,
    transport_type: transport.transport_type ?? null,
    date: transport.transport_date ?? null,
    time: transport.transport_time ?? null,
    time_zone: transport.time_zone ?? null,
  };
}

function toSiteActivity(activity: SiteActivityRow) {
  return {
    name: activity.name ?? null,
    description: activity.description ?? null,
    activity_type: activity.activity_type ?? null,
    date: activity.date ?? null,
    time: activity.time ?? null,
    time_zone: activity.time_zone ?? null,
  };
}

export function toSiteItinerary(rows: SiteItineraryRows) {
  return {
    flights: rows.flights
      .map(toSiteFlight)
      .filter((flight): flight is NonNullable<typeof flight> => flight !== null),
    transport: rows.transport.map(toSiteTransport),
    activities: rows.activities.map(toSiteActivity),
  };
}

/** Hotel nights of a stay (card #854), `null` while its start or check-out date is unknown. */
function hotelNightsOf(accommodation: SiteAccommodationRow): number | null {
  const firstNight = hotelNightStart(accommodation);
  const checkOut = accommodation.check_out_date;
  return firstNight && checkOut ? calculateNights(firstNight, checkOut) : null;
}

export function toSiteAccommodation(accommodation: SiteAccommodationRow) {
  return {
    city: accommodation.city ?? null,
    hotel_name: accommodation.hotel_name ?? null,
    check_in_date: accommodation.check_in_date ?? null,
    first_night_date: accommodation.first_night_date ?? null,
    check_out_date: accommodation.check_out_date ?? null,
    nights: hotelNightsOf(accommodation),
    check_in_time: accommodation.check_in_time ?? null,
    check_out_time: accommodation.check_out_time ?? null,
    time_zone: accommodation.time_zone ?? null,
  };
}
