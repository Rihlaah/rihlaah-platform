// An earlier trip as the start of a new one (card #853): the same flights, hotels, room types and
// transport on the dates of the new departure. Prices and the name start again.

import { hotelNightStart } from '@/lib/utils/hotel-night';
import { diffDateOnlyDays } from '@/lib/utils/time-zone/date-only';
import { requestedTripType } from '@/lib/utils/trip-type';
import { standardHotels, upgradeHotelsOf } from '@/lib/utils/upgrade-hotels';

import { withDepartureDate } from './flight-journey';
import { withNumbersOfJourney } from './flight-lookup';
import { addDays, addMinutes } from './moment';
import { defaultRoomTypes } from './room-types';
import { emptySegment, emptyStay, emptyTripData } from './wizard-data';
import { automaticPickupOf, countsNightBefore, outboundLandingOf } from './wizard-logistics';

import type { Moment } from './moment';
import type { RoomTypeOffer } from './room-types';
import type { CityStay, Direction, TransportMode, TripCreationData } from './wizard-data';
import type {
  FlightSegmentData,
  RoomTypeCount,
  TripAccommodation,
  TripFlight,
  TripTransport,
  TripWithDetails,
} from '@/lib/types';
import type { TripScheduleSettings } from '@/lib/utils/trip-schedule-settings';

const CLOCK_LENGTH = 'HH:MM'.length;
const DATE_LENGTH = 'YYYY-MM-DD'.length;
const TRAIN = 'Trein';
/** The booking settings store this when no number of rooms is known. */
const UNLIMITED_COUNT = 9999;

export type CopySource = Pick<
  TripWithDetails,
  | 'start_date'
  | 'end_date'
  | 'type'
  | 'room_count_mode'
  | 'flights'
  | 'accommodations'
  | 'transport'
>;

export interface CopyInput {
  source: CopySource;
  /** Room types of the standard hotels of the source. */
  roomTypes: RoomTypeCount[];
  departureDate: string;
  settings: TripScheduleSettings;
}

const clock = (time: string | null | undefined): string => (time ?? '').slice(0, CLOCK_LENGTH);
const day = (date: string | null | undefined): string => (date ?? '').slice(0, DATE_LENGTH);

const byLeg = (one: TripFlight, other: TripFlight): number => one.leg_order - other.leg_order;
const flightsOf = (source: CopySource, direction: Direction): TripFlight[] =>
  (source.flights ?? []).filter((flight) => flight.flight_type === direction).sort(byLeg);

function copiedFlight(flight: TripFlight, tripDate: string): FlightSegmentData {
  return emptySegment({
    flight_number: flight.flight_number ?? '',
    departure_airport_id: flight.departure_airport_id ?? '',
    arrival_airport_id: flight.arrival_airport_id ?? '',
    airline_id: flight.airline_id ?? '',
    departure_airport: flight.departure_airport ?? '',
    arrival_airport: flight.arrival_airport ?? '',
    airline: flight.airline ?? '',
    departure_time: clock(flight.departure_time),
    arrival_time: clock(flight.arrival_time),
    flight_date: day(flight.departure_date) || tripDate,
    departure_time_zone: flight.departure_time_zone,
    arrival_time_zone: flight.arrival_time_zone,
  });
}

function copiedJourney(source: CopySource, direction: Direction): FlightSegmentData[] {
  const tripDate = day(direction === 'heen' ? source.start_date : source.end_date);
  const flights = flightsOf(source, direction).map((flight) => copiedFlight(flight, tripDate));
  return flights.length > 0 ? flights : [emptySegment({ flight_date: tripDate })];
}

const firstNightOf = (stay: TripAccommodation): string => day(hotelNightStart(stay));

const staysInOrder = (source: CopySource): TripAccommodation[] =>
  standardHotels(source.accommodations ?? []).sort((one, other) =>
    firstNightOf(one).localeCompare(firstNightOf(other)),
  );

function copiedStay(source: CopySource, stay: TripAccommodation): CityStay {
  const [upgrade] = upgradeHotelsOf(source.accommodations ?? [], stay.id);
  return {
    ...emptyStay(),
    city: stay.city ?? '',
    hotel_name: stay.hotel_name ?? '',
    nights: Math.max(diffDateOnlyDays(firstNightOf(stay), day(stay.check_out_date)) ?? 0, 0),
    ...(upgrade ? { upgrade_hotel_name: upgrade.hotel_name } : {}),
  };
}

interface DatedTransport {
  date: string;
  time: string;
  isTrain: boolean;
}

const momentKey = ({ date, time }: { date: string; time: string }): string => `${date}T${time}`;

const transportInOrder = (transport: TripTransport[]): DatedTransport[] =>
  transport
    .map((record) => ({
      date: day(record.transport_date),
      time: clock(record.transport_time),
      isTrain: record.transport_type === TRAIN,
    }))
    .sort((one, other) => momentKey(one).localeCompare(momentKey(other)));

/** The time a bus had; undefined when it is the automatic one, so it follows a changed train. */
function ownTime(bus: DatedTransport | undefined, automatic: Moment): string | undefined {
  return bus && bus.time !== automatic.time ? bus.time : undefined;
}

/** How the group left the city: everything between two hotels starts on the check-out day. */
function copiedMode(legs: DatedTransport[], settings: TripScheduleSettings): TransportMode {
  const trainIndex = legs.findIndex((leg) => leg.isTrain);
  const train = legs[trainIndex];
  if (!train) {
    return legs[0] ? { mode: 'bus', busDepartureTime: legs[0].time } : { mode: '' };
  }
  const toStation = addMinutes(train, -settings.trainStationTransferBeforeMinutes);
  const toHotel = addMinutes(train, settings.trainToHotelTransferMinutes);
  return {
    mode: 'train',
    trainDepartureTime: train.time,
    stationTransferTime: ownTime(legs[trainIndex - 1], toStation),
    hotelTransferTime: ownTime(legs[trainIndex + 1], toHotel),
  };
}

interface SplitTransport {
  arrival?: DatedTransport;
  departure?: DatedTransport;
  /** The records between each city and the next. */
  between: DatedTransport[][];
}

function splitTransport(stays: TripAccommodation[], records: DatedTransport[]): SplitTransport {
  const departures = stays.slice(0, -1).map((stay) => day(stay.check_out_date));
  const arrival =
    records[0] && records[0].date <= day(stays[0]?.check_in_date) ? records[0] : undefined;
  const lastCheckOut = day(stays.at(-1)?.check_out_date);
  const last = records.at(-1);
  const isDeparture = last && last !== arrival && !last.isTrain && last.date >= lastCheckOut;
  const travels = records.filter(
    (record) => record !== arrival && !(isDeparture && record === last),
  );
  const between = departures.map((start, index) =>
    travels.filter((record) => {
      const end = departures[index + 1];
      return record.date >= start && (!end || record.date < end);
    }),
  );
  return { arrival, departure: isDeparture ? last : undefined, between };
}

/** A transfer on the automatic time stays automatic, so it follows a changed flight. */
function withTransfers(
  data: TripCreationData,
  { arrival, departure }: SplitTransport,
  settings: TripScheduleSettings,
): TripCreationData {
  const landing = outboundLandingOf(data);
  const automatic = addMinutes(landing, settings.arrivalTransferAfterLandingMinutes);
  const arrivalTime = ownTime(arrival, automatic) ?? '';
  const departureTime = ownTime(departure, automaticPickupOf(data, settings)) ?? '';
  return {
    ...data,
    arrivalTransferTime: arrivalTime,
    arrivalTransferOverride: arrivalTime !== '',
    departureTransferTime: departureTime,
    departureTransferOverride: departureTime !== '',
  };
}

function withNightBefore(
  data: TripCreationData,
  stays: TripAccommodation[],
  settings: TripScheduleSettings,
): TripCreationData {
  if (!stays[0]) {
    return data;
  }
  const countNightBefore = firstNightOf(stays[0]) < outboundLandingOf(data).date;
  const isAutomatic = countNightBefore === countsNightBefore(data, settings);
  return isAutomatic ? data : { ...data, countNightBefore };
}

const isKnownCount = (count: number): boolean => count > 0 && count < UNLIMITED_COUNT;

/** Every type a hotel of the trip had; a type the trip did not have is switched off. */
export function copiedRoomTypes(rows: RoomTypeCount[]): RoomTypeOffer[] {
  if (rows.length === 0) {
    return defaultRoomTypes();
  }
  const standard = defaultRoomTypes();
  const known = new Set(standard.map((type) => type.room_type));
  const others = [...new Map(rows.map((row) => [row.room_type, row])).values()]
    .filter((row) => !known.has(row.room_type))
    .map((row) => ({ room_type: row.room_type, places: row.places ?? 1, price: '' }));
  return [...standard, ...others].map((type) => {
    const row = rows.find((candidate) => candidate.room_type === type.room_type);
    return {
      ...type,
      places: row?.places ?? type.places,
      offered: Boolean(row),
      count: row && isKnownCount(row.count) ? row.count : 0,
    };
  });
}

/** The return journey moves as many days as the outbound one. */
function withDeparture(data: TripCreationData, departureDate: string): TripCreationData {
  const days = diffDateOnlyDays(data.heenvlucht[0].flight_date, departureDate) ?? 0;
  const returnDate = data.terugvlucht[0].flight_date;
  return {
    ...data,
    heenvlucht: withDepartureDate(data.heenvlucht, departureDate),
    terugvlucht: returnDate
      ? withDepartureDate(data.terugvlucht, addDays(returnDate, days))
      : data.terugvlucht,
  };
}

export function copiedTripData(input: CopyInput): TripCreationData {
  const { source, settings } = input;
  const stays = staysInOrder(source);
  const split = splitTransport(stays, transportInOrder(source.transport ?? []));
  const roomTypes = copiedRoomTypes(input.roomTypes);
  const hasCounts = roomTypes.every((type) => !type.offered || type.count > 0);
  const original: TripCreationData = {
    ...emptyTripData(requestedTripType(source.type)),
    heenvlucht: copiedJourney(source, 'heen'),
    terugvlucht: copiedJourney(source, 'terug'),
    cities: stays.length > 0 ? stays.map((stay) => copiedStay(source, stay)) : [emptyStay()],
    transportModes: split.between.map((legs) => copiedMode(legs, settings)),
    room_types: roomTypes,
    ...(source.room_count_mode === 'fixed' && hasCounts ? { room_count_mode: 'fixed' } : {}),
  };
  const planned = withNightBefore(withTransfers(original, split, settings), stays, settings);
  const numbered = withNumbersOfJourney(withNumbersOfJourney(planned, 'heen'), 'terug');
  return withDeparture(numbered, input.departureDate);
}
