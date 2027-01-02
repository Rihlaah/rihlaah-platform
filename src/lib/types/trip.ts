import type { AppAccessMode, DefaultAppAccessMode } from './app-access';
import type { Guide } from './guide';
import type { Pilgrim, PilgrimWithGroup } from './pilgrim';
import type { RoomCountMode } from '@/lib/utils/room-count-mode';
import type { TripType } from '@/lib/utils/trip-type';

export interface Trip {
  id: string;
  organization_id: string;
  trip_name: string;
  trip_code: string;
  /** Card #766: fixed at creation. */
  type?: TripType;
  /** Card #766: set on read for a Hajj trip while the module is off; not a column. */
  hajj_read_only?: boolean;
  day_count: number;
  city_count?: number;
  status: 'planned' | 'on_trip' | 'archived';
  start_date: string;
  end_date: string;
  description?: string;
  /** Set when the trip was created by an admin acting as this organization (card #511). */
  created_on_behalf_by_admin?: boolean | null;
  groups_count: number;
  pilgrim_count: number;
  guides_info?: string;
  lead_guide_id?: string | null;

  max_group_size?: number;
  publish_trip_on_site?: boolean;
  notify_on_schedule_change?: boolean;
  /** Card #821: when pilgrims get into the app; the days below only count for `days_before`. */
  app_access_mode?: AppAccessMode;
  show_schedule_days_before_departure?: number;
  send_survey_days_after_trip?: number;
  auto_deactivate_pilgrims_days_after_trip?: number;
  /** Card #608: payment reminder this many days before departure (1–60, null = 21). */
  payment_reminder_days_before_departure?: number | null;
  /** Card #853: absent until the backend ships the column, which means `fixed`. */
  room_count_mode?: RoomCountMode;

  slug?: string | null;

  created_at: string;
  updated_at: string;
}

export interface TripFormData {
  trip_name: string;
  trip_code: string;
  /** Card #766: Umrah when absent. Only read when the trip is created. */
  type?: TripType;
  day_count: number;
  status: 'planned' | 'on_trip' | 'archived';
  start_date: string;
  end_date: string;
  description?: string;
  groups_count?: number;
  pilgrim_count?: number;
  guides_info?: string;
  lead_guide_id?: string | null;
  city_count?: number;
  /** Card #853: absent = the database default. */
  room_count_mode?: RoomCountMode;
}

export interface TripFlight {
  id: string;
  trip_id: string;
  flight_type: 'heen' | 'terug';
  leg_order: number;
  connection_type: 'direct' | 'met_overstap';
  /** Derived by a database trigger from `airline_id`; read-only for the app. */
  airline: string;
  flight_number: string;
  departure_time: string;
  /** Derived by a database trigger from `departure_airport_id`; read-only. */
  departure_airport: string;
  /** Derived by a database trigger from `arrival_airport_id`; read-only. */
  arrival_airport: string;
  arrival_time: string;
  /** Calendar date (YYYY-MM-DD) this segment departs; set per segment. */
  departure_date: string;
  /** IANA zone of the departure airport (card #681); null for old rows. */
  departure_time_zone?: string | null;
  /** IANA zone of the arrival airport (card #681); null for old rows. */
  arrival_time_zone?: string | null;
  created_at: string;
  updated_at: string;
  /**
   * Reference-data FKs. Optional because rows whose backfill found no exact
   * text match keep their legacy text and a NULL id.
   */
  departure_airport_id?: string | null;
  arrival_airport_id?: string | null;
  airline_id?: string | null;
}

/**
 * Columns the app is allowed to write on `trip_flights`.
 *
 * The airport/airline text columns are deliberately absent: a database trigger
 * derives them from the FK ids, so writing text would fight the trigger and
 * would overwrite the value a NULL-id row still relies on for display. An id
 * field is omitted entirely (rather than sent as null) when the flight has no
 * matched reference row, which preserves that stored text.
 */
export interface TripFlightWritePayload {
  flight_type: 'heen' | 'terug';
  leg_order: number;
  connection_type: 'direct' | 'met_overstap';
  flight_number: string;
  departure_time: string;
  arrival_time: string;
  /** Calendar date (YYYY-MM-DD) this segment departs. */
  departure_date: string;
  departure_airport_id?: string;
  arrival_airport_id?: string;
  airline_id?: string;
  /** Sent only when the organiser picked a zone; otherwise the server takes the airport's. */
  departure_time_zone?: string;
  arrival_time_zone?: string;
}

/** Form state of one flight segment in the trip-creation wizard. */
export interface FlightSegmentData {
  flight_type: string;
  flight_number: string;
  /**
   * Reference ids ('' = nothing selected). These are what gets saved; the
   * text fields below mirror the chosen option's label because the step-5
   * timeline preview and the transport route names read them.
   */
  departure_airport_id: string;
  arrival_airport_id: string;
  airline_id: string;
  departure_airport: string;
  airline: string;
  departure_time: string;
  arrival_airport: string;
  arrival_time: string;
  /** Departure date (YYYY-MM-DD); empty means the trip start/end date. */
  flight_date?: string;
  /** IANA zone of the departure airport; empty/null = unknown, the server fills it. */
  departure_time_zone?: string | null;
  /** IANA zone of the arrival airport; empty/null = unknown, the server fills it. */
  arrival_time_zone?: string | null;
}

export interface TripAccommodation {
  id: string;
  trip_id: string;
  city: string;
  hotel_name: string;
  check_in_date: string;
  /** Card #854: first night the room is needed; null or absent = `check_in_date`. */
  first_night_date?: string | null;
  check_out_date: string;
  check_in_time?: string;
  check_out_time?: string;
  /** IANA zone of the stay's place, derived from the city (card #681); null when unknown. */
  time_zone?: string | null;
  /** Card #787: the hotel of the master data this stay is linked to; null = free text. */
  accommodation_id?: string | null;
  /** Card #801: set on an upgrade hotel, to the standard hotel of the same trip. */
  upgrade_of_id?: string | null;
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
  /** IANA zone of the place where the transfer happens (card #681); null for old rows. */
  time_zone?: string | null;
  created_at: string;
  updated_at: string;
}

export interface RoomTypeCount {
  id: string;
  accommodation_id: string;
  room_type: string;
  count: number;
  /** Room-type capacity (card #240): seats one booked room of this type holds. */
  places?: number | null;
  remarks?: string;
  created_at: string;
  updated_at: string;
}

export interface RoomAvailability {
  id: string;
  accommodation_id: string;
  room_number: string;
  room_type: string;
  /**
   * Room capacity, derived from `room_type_counts.places` for the row
   * matching this room's `(accommodation_id, room_type)`. This is not a
   * column on `room_availability` itself.
   */
  places: number;
  is_available: boolean;
  gender_type?: 'Male' | 'Female' | 'Mixed';
  created_at: string;
  updated_at: string;
  assignments?: RoomAssignment[];
  /** Card #680: guides placed in this room; each one takes a bed. */
  guide_assignments?: RoomGuideAssignment[];
  /** Card #869: app organizers placed in this room; each one takes a bed. */
  organizer_assignments?: RoomOrganizerAssignment[];
}

/** An "Organisator (app)" placed in a hotel room (card #869). */
export interface RoomOrganizerAssignment {
  id: string;
  user_id: string;
  assigned_at: string;
  organizer?: { id: string; first_name: string; last_name: string } | null;
}

/** A guide of the trip placed in a hotel room (card #680). */
export interface RoomGuideAssignment {
  id: string;
  guide_id: string;
  assigned_at: string;
  guide?:
    (Pick<Guide, 'id' | 'first_name' | 'last_name'> & { gender?: Guide['gender'] | null }) | null;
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

/** A guide linked to a group through group_guides (card #610). */
export type GroupGuide = Pick<Guide, 'id' | 'first_name' | 'last_name'>;

export interface Group {
  id: string;
  trip_id: string;
  group_name: string;
  max_pilgrims: number;
  created_at: string;
  updated_at: string;

  /** Every guide of the group (zero or more), sorted by name. */
  guides?: GroupGuide[];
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
  organization_id: string;
  max_group_size: number;
  notify_on_schedule_change: boolean;
  /** Card #821: the default for new trips; a trip can also have `off`. */
  app_access_mode?: DefaultAppAccessMode;
  show_schedule_days_before_departure: number;
  send_survey_days_after_trip: number;
  auto_deactivate_pilgrims_days_after_trip: number;
  /** Card #608: organization default copied onto new trips (1–60, null = 21). */
  payment_reminder_days_before_departure: number | null;
  /** Card #854: a landing before this time starts the hotel nights the day before (HH:MM[:SS]). */
  first_night_cutoff_time?: string;
  // Card #853: the times of a new trip's schedule. Absent until the backend ships the columns.
  arrival_transfer_after_landing_minutes?: number;
  check_in_after_transfer_minutes?: number;
  check_out_before_departure_minutes?: number;
  /** HH:MM[:SS] */
  intercity_departure_time?: string;
  bus_to_check_in_minutes?: number;
  train_station_transfer_before_minutes?: number;
  train_to_hotel_transfer_minutes?: number;
  station_to_check_in_minutes?: number;
  airport_transfer_before_flight_minutes?: number;
  room_count_mode?: RoomCountMode;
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
    first_name: string;
    last_name: string;
  };
}
