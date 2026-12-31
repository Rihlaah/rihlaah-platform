import { HAJJ_ROOM_TYPES, type HajjRoomType } from '@/lib/validations/hajj-package.schema';

import type {
  HajjOverviewEditorFlight,
  HajjOverviewEditorLeg,
  HajjOverviewEditorRecord,
  HajjOverviewEditorStay,
} from './overview-editor-types';

// What the inputs of the overview editor hold (every value a text), and the body they send. The
// names are kept next to the ids so a deactivated hotel, airline or airport stays readable.

export interface OverviewLegValues {
  departureAirportId: string;
  departureAirportLabel: string;
  arrivalAirportId: string;
  arrivalAirportLabel: string;
  departureTime: string;
  arrivalTime: string;
  arrivalDayOffset: string;
}

export interface OverviewStayValues {
  cityId: string;
  cityName: string;
  accommodationId: string;
  hotelName: string;
  checkInDate: string;
  checkOutDate: string;
}

export interface OverviewFlightValues {
  airlineId: string;
  airlineName: string;
  flightPrice: string;
  note: string;
  outbound: OverviewLegValues;
  return: OverviewLegValues;
  prices: Record<HajjRoomType, string>;
}

export interface OverviewFormValues {
  startDate: string;
  endDate: string;
  stays: OverviewStayValues[];
  flights: OverviewFlightValues[];
}

type AmountText = (amount: number) => string;

const EMPTY_LEG: OverviewLegValues = {
  departureAirportId: '',
  departureAirportLabel: '',
  arrivalAirportId: '',
  arrivalAirportLabel: '',
  departureTime: '',
  arrivalTime: '',
  arrivalDayOffset: '0',
};

const EMPTY_PRICES: Record<HajjRoomType, string> = {
  '1-persoons': '',
  '2-persoons': '',
  '3-persoons': '',
  '4-persoons': '',
};

export function emptyStayValues(): OverviewStayValues {
  return {
    cityId: '',
    cityName: '',
    accommodationId: '',
    hotelName: '',
    checkInDate: '',
    checkOutDate: '',
  };
}

export function emptyFlightValues(): OverviewFlightValues {
  return {
    airlineId: '',
    airlineName: '',
    flightPrice: '',
    note: '',
    outbound: { ...EMPTY_LEG },
    return: { ...EMPTY_LEG },
    prices: { ...EMPTY_PRICES },
  };
}

function toStayValues(stay: HajjOverviewEditorStay): OverviewStayValues {
  return {
    cityId: stay.cityId,
    cityName: stay.cityName,
    accommodationId: stay.accommodationId,
    hotelName: stay.hotelName,
    checkInDate: stay.checkInDate ?? '',
    checkOutDate: stay.checkOutDate ?? '',
  };
}

function toLegValues(leg: HajjOverviewEditorLeg): OverviewLegValues {
  return {
    departureAirportId: leg.departureAirportId ?? '',
    departureAirportLabel: leg.departureAirportLabel ?? '',
    arrivalAirportId: leg.arrivalAirportId ?? '',
    arrivalAirportLabel: leg.arrivalAirportLabel ?? '',
    departureTime: leg.departureTime ?? '',
    arrivalTime: leg.arrivalTime ?? '',
    arrivalDayOffset: String(leg.arrivalDayOffset),
  };
}

function toFlightValues(
  flight: HajjOverviewEditorFlight,
  amountText: AmountText,
): OverviewFlightValues {
  const textOf = (amount: number | null | undefined) =>
    amount === null || amount === undefined ? '' : amountText(amount);
  return {
    airlineId: flight.airlineId,
    airlineName: flight.airlineName,
    flightPrice: textOf(flight.flightPrice),
    note: flight.note ?? '',
    outbound: toLegValues(flight.outbound),
    return: toLegValues(flight.return),
    prices: Object.fromEntries(
      HAJJ_ROOM_TYPES.map((type) => [type, textOf(flight.prices[type])]),
    ) as Record<HajjRoomType, string>,
  };
}

export function toOverviewFormValues(
  record: HajjOverviewEditorRecord,
  amountText: AmountText,
): OverviewFormValues {
  return {
    startDate: record.startDate ?? '',
    endDate: record.endDate ?? '',
    stays: record.stays.map(toStayValues),
    flights: record.flights.map((flight) => toFlightValues(flight, amountText)),
  };
}

function toLegBody(leg: OverviewLegValues) {
  return {
    departureAirportId: leg.departureAirportId,
    arrivalAirportId: leg.arrivalAirportId,
    departureTime: leg.departureTime,
    arrivalTime: leg.arrivalTime,
    arrivalDayOffset: leg.arrivalDayOffset,
  };
}

/** The body of the save. Only the room types that are ticked on the package have a price. */
export function toOverviewBody(values: OverviewFormValues, offered: HajjRoomType[]) {
  return {
    startDate: values.startDate,
    endDate: values.endDate,
    stays: values.stays.map(({ accommodationId, checkInDate, checkOutDate }) => ({
      accommodationId,
      checkInDate,
      checkOutDate,
    })),
    flights: values.flights.map((flight) => ({
      airlineId: flight.airlineId,
      flightPrice: flight.flightPrice,
      note: flight.note,
      outbound: toLegBody(flight.outbound),
      return: toLegBody(flight.return),
      prices: Object.fromEntries(offered.map((type) => [type, flight.prices[type]])),
    })),
  };
}

export type OverviewBody = ReturnType<typeof toOverviewBody>;
