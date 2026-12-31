import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { rowsOrThrow } from './site-read-result';

// Card #756: the schedule a public trip shows, with public columns only (no
// ids of reference rows, no remarks, no notification or guide settings).

interface AirportRef {
  city: string | null;
  iata_code: string | null;
}

interface AirlineRef {
  iata_code: string | null;
  image_url: string | null;
}

export interface SiteFlightRow {
  flight_type: string;
  leg_order: number | null;
  connection_type: string | null;
  airline: string | null;
  flight_number: string | null;
  departure_date: string | null;
  departure_time: string | null;
  departure_time_zone: string | null;
  departure_airport: string | null;
  arrival_time: string | null;
  arrival_time_zone: string | null;
  arrival_airport: string | null;
  departure_airport_ref: AirportRef | null;
  arrival_airport_ref: AirportRef | null;
  airline_ref: AirlineRef | null;
}

export interface SiteTripFlightRow extends SiteFlightRow {
  trip_id: string;
}

export interface SiteTransportRow {
  route_name: string | null;
  transport_type: string | null;
  transport_date: string | null;
  transport_time: string | null;
  time_zone: string | null;
}

export interface SiteActivityRow {
  name: string | null;
  description: string | null;
  activity_type: string | null;
  date: string | null;
  time: string | null;
  time_zone: string | null;
}

const FLIGHT_COLUMNS =
  'flight_type, leg_order, connection_type, airline, flight_number, departure_date, departure_time, departure_time_zone, departure_airport, arrival_time, arrival_time_zone, arrival_airport, departure_airport_ref:airports!departure_airport_id(city, iata_code), arrival_airport_ref:airports!arrival_airport_id(city, iata_code), airline_ref:airlines!airline_id(iata_code, image_url)';
const TRANSPORT_COLUMNS = 'route_name, transport_type, transport_date, transport_time, time_zone';
const ACTIVITY_COLUMNS = 'name, description, activity_type, date, time, time_zone';

export interface SiteItineraryRows {
  flights: SiteFlightRow[];
  transport: SiteTransportRow[];
  activities: SiteActivityRow[];
}

export async function findItinerary(tripId: string): Promise<SiteItineraryRows> {
  const supabase = getSupabaseAdmin();
  const [flights, transport, activities] = await Promise.all([
    supabase
      .from('trip_flights')
      .select(FLIGHT_COLUMNS)
      .eq('trip_id', tripId)
      .order('flight_type', { ascending: true })
      .order('leg_order', { ascending: true }),
    supabase
      .from('trip_transport')
      .select(TRANSPORT_COLUMNS)
      .eq('trip_id', tripId)
      .order('transport_date', { ascending: true })
      .order('transport_time', { ascending: true }),
    supabase
      .from('activities')
      .select(ACTIVITY_COLUMNS)
      .eq('trip_id', tripId)
      .eq('show_in_schedule', true)
      .order('date', { ascending: true })
      .order('time', { ascending: true }),
  ]);
  return {
    flights: rowsOrThrow<SiteFlightRow>(flights, 'flights'),
    transport: rowsOrThrow<SiteTransportRow>(transport, 'transport'),
    activities: rowsOrThrow<SiteActivityRow>(activities, 'activities'),
  };
}

/** The flights of every given trip in one read, grouped by trip (trips without flights are absent). */
export async function findFlightsPerTrip(tripIds: string[]): Promise<Map<string, SiteFlightRow[]>> {
  const flightsPerTrip = new Map<string, SiteFlightRow[]>();
  if (tripIds.length === 0) {
    return flightsPerTrip;
  }
  const result = await getSupabaseAdmin()
    .from('trip_flights')
    .select(`trip_id, ${FLIGHT_COLUMNS}`)
    .in('trip_id', tripIds);
  for (const row of rowsOrThrow<SiteTripFlightRow>(result, 'flights of trips')) {
    flightsPerTrip.set(row.trip_id, [...(flightsPerTrip.get(row.trip_id) ?? []), row]);
  }
  return flightsPerTrip;
}
