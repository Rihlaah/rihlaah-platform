import type { Guide } from './guide';
import type { Pilgrim, PilgrimWithGroup } from './pilgrim';

export interface Trip {
  id: string;
  organisatie_id: string;
  reisnaam: string;
  reiscode: string;
  aantal_dagen: number;
  aantal_steden?: number;
  status: 'gepland' | 'op_reis' | 'gearchiveerd';
  startdatum: string;
  einddatum: string;
  beschrijving?: string;
  groups_count: number;
  pelgrims_count: number;
  begeleiders_info?: string;
  begeleider_id?: string;

  max_groepsgrootte?: number;
  reis_publiceren_op_site?: boolean;
  pushbericht_reisschema_wijziging?: boolean;
  toon_reisschema_dagen_voor_vertrek?: number;
  stuur_survey_dagen_na_reis?: number;
  auto_deactiveer_pelgrims_dagen_na_reis?: number;

  slug?: string | null;

  created_at: string;
  updated_at: string;
}

export interface TripFormData {
  reisnaam: string;
  reiscode: string;
  aantal_dagen: number;
  status: 'gepland' | 'op_reis' | 'gearchiveerd';
  startdatum: string;
  einddatum: string;
  beschrijving?: string;
  groups_count?: number;
  pelgrims_count?: number;
  begeleiders_info?: string;
  begeleider_id?: string;
  aantal_steden?: number;
}

export interface TripFlight {
  id: string;
  trip_id: string;
  flight_type: 'heen' | 'terug';
  leg_order: number;
  connection_type: 'direct' | 'met_overstap';
  airline: string;
  flight_number: string;
  departure_time: string;
  departure_airport: string;
  arrival_airport: string;
  arrival_time: string;
  created_at: string;
  updated_at: string;
}

export interface TripAccommodation {
  id: string;
  trip_id: string;
  city: string;
  hotel_name: string;
  check_in_date: string;
  check_out_date: string;
  check_in_time?: string;
  check_out_time?: string;
  created_at: string;
  updated_at: string;
}

export interface TripTransport {
  id: string;
  trip_id: string;
  route_name: string;
  transport_type: string;
  transport_date: string;
  transport_time: string;
  created_at: string;
  updated_at: string;
}

export interface RoomTypeCount {
  id: string;
  accommodation_id: string;
  room_type: string;
  count: number;
  remarks?: string;
  created_at: string;
  updated_at: string;
}

export interface RoomAvailability {
  id: string;
  accommodation_id: string;
  room_number: string;
  room_type: string;
  max_occupancy: number;
  is_available: boolean;
  gender_type?: 'Man' | 'Vrouw' | 'Gemengd';
  created_at: string;
  updated_at: string;
  assignments?: RoomAssignment[];
}

export interface RoomAssignment {
  id: string;
  room_availability_id: string;
  pilgrim_id: string;
  assigned_at: string;
  assigned_by?: string | null;
  pilgrim?: Pilgrim;
}

export interface AccommodationWithRooms extends TripAccommodation {
  room_availability?: RoomAvailability[];
  room_assignments?: RoomAssignment[];
}

export interface Group {
  id: string;
  trip_id: string;
  group_name: string;
  guide_id?: string | null;
  max_pilgrims: number;
  created_at: string;
  updated_at: string;

  guide?: Guide;
  pilgrims?: Pilgrim[];
  pilgrim_count?: number;
}

export interface GroupPilgrim {
  id: string;
  group_id: string;
  pilgrim_id: string;
  assigned_at: string;

  pilgrim?: Pilgrim;
  group?: Group;
}

export interface TripSettings {
  id: string;
  organisatie_id: string;
  max_groepsgrootte: number;
  pushbericht_reisschema_wijziging: boolean;
  toon_reisschema_dagen_voor_vertrek: number;
  stuur_survey_dagen_na_reis: number;
  auto_deactiveer_pelgrims_dagen_na_reis: number;
  created_at: string;
  updated_at: string;
}

export interface TripWithDetails extends Trip {
  flights: TripFlight[];
  accommodations: TripAccommodation[];
  transport: TripTransport[];
  pilgrims?: PilgrimWithGroup[];
  groups?: Group[];
  begeleider?: {
    id: string;
    voornaam: string;
    achternaam: string;
  };
}
