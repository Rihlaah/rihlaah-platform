// The day by day schedule the organizer checks before the trip is created (card #853), and the
// edit of one of its times.

import { airportCity, landingDateOf } from './flight-journey';
import { withStayPatch } from './stays';

import type {
  CityStay,
  Direction,
  TransportLeg,
  TransportMode,
  TransportRecord,
  TripCreationData,
} from './wizard-data';
import type { FlightSegmentData } from '@/lib/types';

export type ScheduleTime =
  TransportLeg | { kind: 'checkIn'; index: number } | { kind: 'checkOut'; index: number };

export type ScheduleText =
  | { key: 'departure'; place: string; flightNumber: string }
  | {
      key: 'landing' | 'toHotel' | 'checkIn' | 'checkOut' | 'toStation' | 'toAirport';
      place: string;
    }
  | { key: 'between'; from: string; to: string };

export interface ScheduleRow {
  date: string;
  time: string;
  kind: 'flight' | 'bus' | 'train' | 'hotel';
  text: ScheduleText;
  /** What "Wijzig" changes; flight times come from the flights. */
  edit?: ScheduleTime;
}

export interface ScheduleDay {
  date: string;
  rows: ScheduleRow[];
}

function flightRows(segment: FlightSegmentData, tripDate: string): ScheduleRow[] {
  return [
    {
      date: segment.flight_date || tripDate,
      time: segment.departure_time,
      kind: 'flight',
      text: {
        key: 'departure',
        place: airportCity(segment.departure_airport),
        flightNumber: segment.flight_number,
      },
    },
    {
      date: landingDateOf(segment, tripDate),
      time: segment.arrival_time,
      kind: 'flight',
      text: { key: 'landing', place: airportCity(segment.arrival_airport) },
    },
  ];
}

const journeyRows = (trip: TripCreationData, direction: Direction): ScheduleRow[] =>
  direction === 'heen'
    ? trip.heenvlucht.flatMap((segment) => flightRows(segment, trip.start_date))
    : trip.terugvlucht.flatMap((segment) => flightRows(segment, trip.end_date));

function legText(trip: TripCreationData, leg: TransportLeg): ScheduleText {
  if (leg.kind === 'arrival') {
    return { key: 'toHotel', place: trip.cities[0].hotel_name };
  }
  if (leg.kind === 'departure') {
    return { key: 'toAirport', place: airportCity(trip.terugvlucht[0].departure_airport) };
  }
  const [from, to] = [trip.cities[leg.index], trip.cities[leg.index + 1]];
  if (leg.kind === 'toStation') {
    return { key: 'toStation', place: from.city };
  }
  return leg.kind === 'toHotel'
    ? { key: 'toHotel', place: to.hotel_name }
    : { key: 'between', from: from.city, to: to.city };
}

const transportRow = (trip: TripCreationData, record: TransportRecord): ScheduleRow => ({
  date: record.transport_date,
  time: record.transport_time,
  kind: record.leg.kind === 'train' ? 'train' : 'bus',
  text: legText(trip, record.leg),
  edit: record.leg,
});

function stayRows(stay: CityStay, index: number): { checkIn: ScheduleRow; checkOut: ScheduleRow } {
  const rowOf = (kind: 'checkIn' | 'checkOut', date: string, time: string): ScheduleRow => ({
    date,
    time,
    kind: 'hotel',
    text: { key: kind, place: stay.hotel_name },
    edit: { kind, index },
  });
  return {
    checkIn: rowOf('checkIn', stay.check_in_date, stay.check_in_time),
    checkOut: rowOf('checkOut', stay.check_out_date, stay.check_out_time),
  };
}

/** Everything that happens, in the order of the journey. */
function rowsInOrder(trip: TripCreationData): ScheduleRow[] {
  const stays = trip.cities.map(stayRows);
  const legs = (isPart: (leg: TransportLeg) => boolean): ScheduleRow[] =>
    trip.transport
      .filter((record) => isPart(record.leg))
      .map((record) => transportRow(trip, record));
  const cityRows = stays.flatMap(({ checkIn, checkOut }, index) => [
    checkIn,
    checkOut,
    ...legs((leg) => 'index' in leg && leg.index === index),
  ]);
  return [
    ...journeyRows(trip, 'heen'),
    ...legs((leg) => leg.kind === 'arrival'),
    ...cityRows,
    ...legs((leg) => leg.kind === 'departure'),
    ...journeyRows(trip, 'terug'),
  ];
}

export function scheduleDaysOf(trip: TripCreationData): ScheduleDay[] {
  const days = new Map<string, ScheduleRow[]>();
  for (const row of rowsInOrder(trip)) {
    days.set(row.date, [...(days.get(row.date) ?? []), row]);
  }
  return [...days.entries()]
    .sort(([one], [other]) => one.localeCompare(other))
    .map(([date, rows]) => ({ date, rows }));
}

export const withTransportMode = (
  data: TripCreationData,
  index: number,
  patch: Partial<TransportMode>,
): TripCreationData => ({
  ...data,
  transportModes: data.transportModes.map((mode, position) =>
    position === index ? { ...mode, ...patch } : mode,
  ),
});

// A moved transfer takes the times that depend on it along, so an earlier edit of those ends.
const AUTOMATIC_CHECK_IN = { check_in_time: '', check_in_time_override: false };
const AUTOMATIC_CHECK_OUT = { check_out_time: '', check_out_time_override: false };

/** Another way to travel starts on its own default times. */
export function withTransportChoice(
  data: TripCreationData,
  index: number,
  mode: TransportMode['mode'],
): TripCreationData {
  const transportModes = data.transportModes.map((current, position) =>
    position === index ? { mode } : current,
  );
  const changed = { ...data, transportModes };
  return withStayPatch(
    withStayPatch(changed, index, AUTOMATIC_CHECK_OUT),
    index + 1,
    AUTOMATIC_CHECK_IN,
  );
}

const LEG_TIME_FIELDS = {
  bus: 'busDepartureTime',
  train: 'trainDepartureTime',
  toStation: 'stationTransferTime',
  toHotel: 'hotelTransferTime',
} as const;

function withLegTime(data: TripCreationData, leg: TransportLeg, time: string): TripCreationData {
  if (leg.kind === 'arrival') {
    const moved = { ...data, arrivalTransferTime: time, arrivalTransferOverride: true };
    return withStayPatch(moved, 0, AUTOMATIC_CHECK_IN);
  }
  if (leg.kind === 'departure') {
    const moved = { ...data, departureTransferTime: time, departureTransferOverride: true };
    return withStayPatch(moved, data.cities.length - 1, AUTOMATIC_CHECK_OUT);
  }
  const moved = withTransportMode(data, leg.index, { [LEG_TIME_FIELDS[leg.kind]]: time });
  const followed = withStayPatch(moved, leg.index + 1, AUTOMATIC_CHECK_IN);
  return leg.kind === 'toHotel'
    ? followed
    : withStayPatch(followed, leg.index, AUTOMATIC_CHECK_OUT);
}

export function withScheduleTime(
  data: TripCreationData,
  edit: ScheduleTime,
  time: string,
): TripCreationData {
  if (edit.kind === 'checkIn') {
    return withStayPatch(data, edit.index, { check_in_time: time, check_in_time_override: true });
  }
  if (edit.kind === 'checkOut') {
    return withStayPatch(data, edit.index, { check_out_time: time, check_out_time_override: true });
  }
  return withLegTime(data, edit, time);
}
