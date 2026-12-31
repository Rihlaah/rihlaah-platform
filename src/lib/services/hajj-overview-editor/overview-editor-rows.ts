// The editor's read of `hajj_packages` with its stays and flights, and the arguments of the RPC
// that replaces them (`rpc_save_hajj_package_overview`).

export interface EditorAirportRow {
  city: string;
  name: string;
}

export interface EditorStayRow {
  accommodation_id: string;
  check_in_date: string | null;
  check_out_date: string | null;
  sort_order: number;
  accommodations: { name: string; city_id: string; cities: { name: string } | null } | null;
}

export interface EditorFlightRow {
  airline_id: string;
  airlines: { name: string } | null;
  flight_price: number | null;
  note: string | null;
  sort_order: number;
  price_1_person: number | null;
  price_2_person: number | null;
  price_3_person: number | null;
  price_4_person: number | null;
  outbound_departure_airport_id: string | null;
  outbound_arrival_airport_id: string | null;
  outbound_departure_time: string | null;
  outbound_arrival_time: string | null;
  outbound_arrival_day_offset: number;
  return_departure_airport_id: string | null;
  return_arrival_airport_id: string | null;
  return_departure_time: string | null;
  return_arrival_time: string | null;
  return_arrival_day_offset: number;
  outbound_departure_airport: EditorAirportRow | null;
  outbound_arrival_airport: EditorAirportRow | null;
  return_departure_airport: EditorAirportRow | null;
  return_arrival_airport: EditorAirportRow | null;
}

export interface EditorOverviewRow {
  start_date: string | null;
  end_date: string | null;
  hajj_package_stays: EditorStayRow[];
  hajj_package_flights: EditorFlightRow[];
}

export interface OverviewSaveLeg {
  departure_airport_id: string | null;
  arrival_airport_id: string | null;
  departure_time: string | null;
  arrival_time: string | null;
  arrival_day_offset: number;
}

export interface OverviewSaveArgs {
  p_start_date: string | null;
  p_end_date: string | null;
  p_stays: {
    accommodation_id: string;
    check_in_date: string | null;
    check_out_date: string | null;
  }[];
  p_flights: {
    airline_id: string;
    flight_price: number | null;
    note: string | null;
    outbound: OverviewSaveLeg;
    return: OverviewSaveLeg;
    prices: Record<string, number | null>;
  }[];
}
