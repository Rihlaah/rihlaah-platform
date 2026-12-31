import type { HajjRoomType } from '@/lib/validations/hajj-package.schema';

// The packages overview as PostgREST returns it: `hajj_packages` with its stays and flight
// options. Embedded rows have no order of their own, so every one carries `sort_order`.

export interface OverviewStayRow {
  check_in_date: string | null;
  check_out_date: string | null;
  sort_order: number;
  accommodations: {
    name: string;
    stars: number | null;
    image_url: string | null;
    distance_to_mosque_meters: number | null;
    cities: { name: string } | null;
  } | null;
}

export interface OverviewAirportRow {
  city: string;
  iata_code: string | null;
}

export interface OverviewFlightRow {
  flight_price: number | null;
  note: string | null;
  sort_order: number;
  price_1_person: number | null;
  price_2_person: number | null;
  price_3_person: number | null;
  price_4_person: number | null;
  outbound_departure_time: string | null;
  outbound_arrival_time: string | null;
  outbound_arrival_day_offset: number;
  return_departure_time: string | null;
  return_arrival_time: string | null;
  return_arrival_day_offset: number;
  airlines: { id: string; name: string; iata_code: string | null } | null;
  outbound_departure_airport: OverviewAirportRow | null;
  outbound_arrival_airport: OverviewAirportRow | null;
  return_departure_airport: OverviewAirportRow | null;
  return_arrival_airport: OverviewAirportRow | null;
}

export interface OverviewPackageRow {
  id: string;
  name: string;
  category: string | null;
  room_types: HajjRoomType[];
  start_date: string | null;
  end_date: string | null;
  hajj_package_stays: OverviewStayRow[];
  hajj_package_flights: OverviewFlightRow[];
}
