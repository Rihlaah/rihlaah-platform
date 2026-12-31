import { airportLabel } from '@/lib/utils/flight-options';
import { HAJJ_ROOM_TYPES, type HajjRoomType } from '@/lib/validations/hajj-package.schema';

import type {
  EditorFlightRow,
  EditorOverviewRow,
  EditorStayRow,
  OverviewSaveArgs,
  OverviewSaveLeg,
} from './overview-editor-rows';
import type {
  HajjOverviewEditorFlight,
  HajjOverviewEditorLeg,
  HajjOverviewEditorRecord,
  HajjOverviewEditorStay,
} from './overview-editor-types';
import type { HajjOverviewPrices } from '@/lib/types/hajj-packages-overview';
import type { HajjPackageOverviewInput } from '@/lib/validations/hajj-package-overview.schema';

const PRICE_COLUMNS = {
  '1-persoons': 'price_1_person',
  '2-persoons': 'price_2_person',
  '3-persoons': 'price_3_person',
  '4-persoons': 'price_4_person',
} as const satisfies Record<HajjRoomType, keyof EditorFlightRow>;

const CLOCK_LENGTH = 'HH:MM'.length;

const inOrder = <Row extends { sort_order: number }>(rows: Row[]): Row[] =>
  [...rows].sort((first, second) => first.sort_order - second.sort_order);

const clock = (time: string | null): string | null => time?.slice(0, CLOCK_LENGTH) ?? null;

function toStay(row: EditorStayRow): HajjOverviewEditorStay {
  return {
    accommodationId: row.accommodation_id,
    hotelName: row.accommodations?.name ?? '',
    cityId: row.accommodations?.city_id ?? '',
    cityName: row.accommodations?.cities?.name ?? '',
    checkInDate: row.check_in_date,
    checkOutDate: row.check_out_date,
  };
}

function toLeg(row: EditorFlightRow, way: 'outbound' | 'return'): HajjOverviewEditorLeg {
  const departure = row[`${way}_departure_airport`];
  const arrival = row[`${way}_arrival_airport`];
  return {
    departureAirportId: row[`${way}_departure_airport_id`],
    departureAirportLabel: departure ? airportLabel(departure) : null,
    arrivalAirportId: row[`${way}_arrival_airport_id`],
    arrivalAirportLabel: arrival ? airportLabel(arrival) : null,
    departureTime: clock(row[`${way}_departure_time`]),
    arrivalTime: clock(row[`${way}_arrival_time`]),
    arrivalDayOffset: row[`${way}_arrival_day_offset`],
  };
}

function toPrices(row: EditorFlightRow): HajjOverviewPrices {
  return Object.fromEntries(
    HAJJ_ROOM_TYPES.flatMap((type) => {
      const price = row[PRICE_COLUMNS[type]];
      return price === null ? [] : [[type, price]];
    }),
  );
}

function toFlight(row: EditorFlightRow): HajjOverviewEditorFlight {
  return {
    airlineId: row.airline_id,
    airlineName: row.airlines?.name ?? '',
    flightPrice: row.flight_price,
    note: row.note,
    outbound: toLeg(row, 'outbound'),
    return: toLeg(row, 'return'),
    prices: toPrices(row),
  };
}

export function toEditorRecord(row: EditorOverviewRow): HajjOverviewEditorRecord {
  return {
    startDate: row.start_date,
    endDate: row.end_date,
    stays: inOrder(row.hajj_package_stays).map(toStay),
    flights: inOrder(row.hajj_package_flights).map(toFlight),
  };
}

type InputLeg = HajjPackageOverviewInput['flights'][number]['outbound'];

function toSaveLeg(leg: InputLeg): OverviewSaveLeg {
  return {
    departure_airport_id: leg.departureAirportId,
    arrival_airport_id: leg.arrivalAirportId,
    departure_time: leg.departureTime,
    arrival_time: leg.arrivalTime,
    arrival_day_offset: leg.arrivalDayOffset,
  };
}

/** The order of the lists is the order the page shows. */
export function toSaveArgs(input: HajjPackageOverviewInput): OverviewSaveArgs {
  return {
    p_start_date: input.startDate,
    p_end_date: input.endDate,
    p_stays: input.stays.map((stay) => ({
      accommodation_id: stay.accommodationId,
      check_in_date: stay.checkInDate,
      check_out_date: stay.checkOutDate,
    })),
    p_flights: input.flights.map((flight) => ({
      airline_id: flight.airlineId,
      flight_price: flight.flightPrice,
      note: flight.note,
      outbound: toSaveLeg(flight.outbound),
      return: toSaveLeg(flight.return),
      prices: flight.prices,
    })),
  };
}
