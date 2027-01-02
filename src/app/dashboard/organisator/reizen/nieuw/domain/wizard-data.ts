// What the organizer enters in the new-trip wizard (card #853). Dates and times that follow from it
// are filled in by `plannedTrip` (wizard-logistics.ts).

import { UMRAH_TRIP_TYPE } from '@/lib/utils/trip-type';

import { defaultRoomTypes } from './room-types';

import type { RoomTypeOffer } from './room-types';
import type { FlightSegmentData } from '@/lib/types';
import type { RoomCountMode } from '@/lib/utils/trip-schedule-settings';
import type { TripType } from '@/lib/utils/trip-type';

export type Direction = 'heen' | 'terug';

export interface CityStay {
  city: string;
  hotel_name: string;
  /** Card #801: undefined = no upgrade hotel row; '' = the row has no hotel yet. */
  upgrade_hotel_name?: string;
  /** Card #854: first night the room is needed; the day before an early landing. */
  first_night_date?: string;
  check_in_date: string;
  check_out_date: string;
  check_in_time: string;
  check_out_time: string;
  nights: number;
  /** True once the organizer edited the time; it is then no longer filled in. */
  check_in_time_override?: boolean;
  check_out_time_override?: boolean;
}

/** How the group travels from one city to the next; an empty time takes the default. */
export interface TransportMode {
  mode: 'bus' | 'train' | '';
  busDepartureTime?: string;
  trainDepartureTime?: string;
  /** Bus from the hotel to the station, and from the station to the next hotel. */
  stationTransferTime?: string;
  hotelTransferTime?: string;
}

/** Which part of the trip a transport record is, so the schedule can name and edit it. */
export type TransportLeg =
  | { kind: 'arrival' }
  | { kind: 'departure' }
  | { kind: 'bus' | 'toStation' | 'train' | 'toHotel'; index: number };

export interface TransportRecord {
  route_name: string;
  transport_type: string;
  transport_date: string;
  transport_time: string;
  leg: TransportLeg;
}

export interface TripCreationData {
  trip_type: TripType;
  trip_name: string;
  /** False while the name follows the flights. */
  trip_name_edited?: boolean;
  /** Derived from the flights. */
  start_date: string;
  end_date: string;
  lead_guide_id: string;
  /** Card #854: whether the night before the landing counts; undefined = the organization's rule. */
  countNightBefore?: boolean;
  cities: CityStay[];
  heenvlucht: FlightSegmentData[];
  terugvlucht: FlightSegmentData[];
  /** The flight numbers as typed, which may not be looked up yet. */
  flight_numbers: Record<Direction, string>;
  /** transportModes[i] goes from city i to city i + 1. */
  transportModes: TransportMode[];
  transport: TransportRecord[];
  arrivalTransferTime: string;
  arrivalTransferOverride: boolean;
  departureTransferTime: string;
  departureTransferOverride: boolean;
  room_types: RoomTypeOffer[];
  /** Undefined = the organization's default. */
  room_count_mode?: RoomCountMode;
}

export function emptySegment(values: Partial<FlightSegmentData> = {}): FlightSegmentData {
  return {
    flight_type: '',
    flight_number: '',
    departure_airport_id: '',
    arrival_airport_id: '',
    airline_id: '',
    departure_airport: '',
    airline: '',
    departure_time: '',
    arrival_airport: '',
    arrival_time: '',
    flight_date: '',
    ...values,
  };
}

export function emptyStay(): CityStay {
  return {
    city: '',
    hotel_name: '',
    check_in_date: '',
    check_out_date: '',
    check_in_time: '',
    check_out_time: '',
    nights: 0,
  };
}

export function emptyTripData(tripType: TripType = UMRAH_TRIP_TYPE): TripCreationData {
  return {
    trip_type: tripType,
    trip_name: '',
    trip_name_edited: false,
    start_date: '',
    end_date: '',
    lead_guide_id: '',
    cities: [emptyStay(), emptyStay()],
    heenvlucht: [emptySegment()],
    terugvlucht: [emptySegment()],
    flight_numbers: { heen: '', terug: '' },
    transportModes: [{ mode: '' }],
    transport: [],
    arrivalTransferTime: '',
    arrivalTransferOverride: false,
    departureTransferTime: '',
    departureTransferOverride: false,
    room_types: defaultRoomTypes(),
  };
}
