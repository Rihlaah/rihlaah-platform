// Dates and times the trip wizard fills in from the flights, the nights and the transport between
// the cities: transfers, first hotel nights, check-ins and check-outs (cards #853, #854, #855).
// The offsets are the organization's own (`TripScheduleSettings`).

import { proposedFirstNight } from '@/lib/utils/hotel-night';
import { stayRouteName } from '@/lib/utils/upgrade-hotels';

import { landingDateOf, withTripDates } from './flight-journey';
import { addDays, addMinutes, firstAtOrAfter, lastBefore } from './moment';

import type { Moment } from './moment';
import type { CityStay, TransportLeg, TransportRecord, TripCreationData } from './wizard-data';
import type { Landing } from '@/lib/utils/hotel-night';
import type { TripScheduleSettings } from '@/lib/utils/trip-schedule-settings';

const START_OF_DAY = '00:00';

/** When the outbound journey lands, on the local clock of the arrival airport. */
export function outboundLandingOf(data: TripCreationData): Landing {
  const lastSegment = data.heenvlucht.at(-1);
  return lastSegment
    ? { date: landingDateOf(lastSegment, data.start_date), time: lastSegment.arrival_time }
    : { date: '', time: '' };
}

/** When the return journey leaves, on the local clock of the departure airport. */
export function returnDepartureOf(data: TripCreationData): Moment {
  const flight = data.terugvlucht[0];
  return { date: flight?.flight_date || data.end_date, time: flight?.departure_time ?? '' };
}

/** The pickup for the return flight when the organizer does not choose a time. */
export function automaticPickupOf(data: TripCreationData, settings: TripScheduleSettings): Moment {
  return addMinutes(returnDepartureOf(data), -settings.airportTransferBeforeFlightMinutes);
}

/** Whether the night before the landing is a hotel night: the organizer's choice, else the limit. */
export function countsNightBefore(data: TripCreationData, settings: TripScheduleSettings): boolean {
  const landing = outboundLandingOf(data);
  return (
    data.countNightBefore ?? proposedFirstNight(landing, settings.firstNightCutoff) !== landing.date
  );
}

export function firstHotelNightOf(data: TripCreationData, settings: TripScheduleSettings): string {
  const { date } = outboundLandingOf(data);
  return date && countsNightBefore(data, settings) ? addDays(date, -1) : date;
}

const hotelName = (stay: CityStay, index: number): string =>
  stayRouteName(stay, `Hotel Stad ${index + 1}`);
const stationName = (stay: CityStay, index: number): string =>
  `Station ${stay.city || `Stad ${index + 1}`}`;

interface RecordInput {
  from: string;
  to: string;
  leg: TransportLeg;
  at: Moment;
}

function recordOf({ from, to, leg, at }: RecordInput): TransportRecord {
  return {
    route_name: `${from} > ${to}`,
    transport_type: leg.kind === 'train' ? 'Trein' : 'Bus',
    transport_date: at.date,
    transport_time: at.time,
    leg,
  };
}

/** Guests leave their room before the bus; never on the day before it. */
function withCheckOutBefore(
  stay: CityStay,
  departure: Moment,
  settings: TripScheduleSettings,
): CityStay {
  if (stay.check_out_time_override || !departure.time) {
    return stay;
  }
  const checkOut = addMinutes(departure, -settings.checkOutBeforeDepartureMinutes);
  const isSameDay = checkOut.date === departure.date;
  return { ...stay, check_out_time: isSameDay ? checkOut.time : START_OF_DAY };
}

/** A stay ends the entered nights after its first hotel night. */
function withNights(stay: CityStay, firstNight: string): CityStay {
  const checkOutDate = firstNight ? addDays(firstNight, Math.max(stay.nights, 0)) : '';
  return { ...stay, first_night_date: firstNight, check_out_date: checkOutDate };
}

interface Arrival {
  /** When the last bus to the hotel leaves. */
  leaves: Moment;
  checkIn: Moment;
}

function withArrival(stay: CityStay, { leaves, checkIn }: Arrival): CityStay {
  const at =
    stay.check_in_time_override && stay.check_in_time
      ? firstAtOrAfter(leaves, stay.check_in_time)
      : checkIn;
  return { ...stay, check_in_date: at.date, check_in_time: at.time };
}

interface Plan {
  stays: CityStay[];
  records: TransportRecord[];
}

function planArrival(data: TripCreationData, settings: TripScheduleSettings): Plan {
  const landing = outboundLandingOf(data);
  const firstNight = firstHotelNightOf(data, settings);
  const [first, ...others] = data.cities;
  if (!first || !landing.time) {
    return { stays: data.cities, records: [] };
  }
  const leaves =
    data.arrivalTransferOverride && data.arrivalTransferTime
      ? firstAtOrAfter(landing, data.arrivalTransferTime)
      : addMinutes(landing, settings.arrivalTransferAfterLandingMinutes);
  const checkIn = addMinutes(leaves, settings.checkInAfterTransferMinutes);
  const airport = data.heenvlucht.at(-1)?.arrival_airport ?? '';
  return {
    stays: [withNights(withArrival(first, { leaves, checkIn }), firstNight), ...others],
    records: [
      recordOf({ from: airport, to: hotelName(first, 0), leg: { kind: 'arrival' }, at: leaves }),
    ],
  };
}

interface CityPair {
  data: TripCreationData;
  settings: TripScheduleSettings;
  from: CityStay;
  to: CityStay;
  /** Position of `from`. */
  index: number;
}

interface PairPlan extends Arrival {
  /** When the guests leave the hotel of the first city. */
  departure: Moment;
  records: TransportRecord[];
}

function planBus({ data, settings, from, to, index }: CityPair): PairPlan {
  const time = data.transportModes[index].busDepartureTime || settings.intercityDepartureTime;
  const leaves = { date: from.check_out_date, time };
  return {
    departure: leaves,
    leaves,
    checkIn: addMinutes(leaves, settings.busToCheckInMinutes),
    records: [
      recordOf({
        from: hotelName(from, index),
        to: hotelName(to, index + 1),
        leg: { kind: 'bus', index },
        at: leaves,
      }),
    ],
  };
}

/** The train, and the bus that leaves the hotel for it on the check-out day. */
function trainDeparture({ data, settings, from, index }: CityPair): { bus: Moment; train: Moment } {
  const mode = data.transportModes[index];
  const time = mode.trainDepartureTime || settings.intercityDepartureTime;
  const busFor = (train: Moment): Moment =>
    mode.stationTransferTime
      ? lastBefore(train, mode.stationTransferTime)
      : addMinutes(train, -settings.trainStationTransferBeforeMinutes);
  const train = { date: from.check_out_date, time };
  const bus = busFor(train);
  if (bus.date >= train.date) {
    return { bus, train };
  }
  // A night train: the group leaves the hotel on the check-out day and travels after midnight.
  const nextDay = { ...train, date: addDays(train.date, 1) };
  return { bus: busFor(nextDay), train: nextDay };
}

function planTrain(pair: CityPair): PairPlan {
  const { data, settings, from, to, index } = pair;
  const { bus, train } = trainDeparture(pair);
  const { hotelTransferTime } = data.transportModes[index];
  const toHotel = hotelTransferTime
    ? firstAtOrAfter(train, hotelTransferTime)
    : addMinutes(train, settings.trainToHotelTransferMinutes);
  const [fromStation, toStation] = [stationName(from, index), stationName(to, index + 1)];
  return {
    departure: bus,
    leaves: toHotel,
    checkIn: addMinutes(toHotel, settings.stationToCheckInMinutes),
    records: [
      recordOf({
        from: hotelName(from, index),
        to: fromStation,
        leg: { kind: 'toStation', index },
        at: bus,
      }),
      recordOf({ from: fromStation, to: toStation, leg: { kind: 'train', index }, at: train }),
      recordOf({
        from: toStation,
        to: hotelName(to, index + 1),
        leg: { kind: 'toHotel', index },
        at: toHotel,
      }),
    ],
  };
}

function planPair(pair: CityPair): PairPlan | null {
  const mode = pair.data.transportModes[pair.index]?.mode;
  if (!mode || !pair.from.check_out_date) {
    return null;
  }
  return mode === 'bus' ? planBus(pair) : planTrain(pair);
}

/** Each city starts on the day the guests leave the previous one. */
function planIntercity(data: TripCreationData, settings: TripScheduleSettings, plan: Plan): Plan {
  const stays = [...plan.stays];
  const records = [...plan.records];
  for (let index = 0; index < stays.length - 1; index++) {
    const [from, to] = [stays[index], stays[index + 1]];
    const pair = planPair({ data, settings, from, to, index });
    if (pair) {
      stays[index] = withCheckOutBefore(from, pair.departure, settings);
      records.push(...pair.records);
    }
    const arrived = pair ? withArrival(to, pair) : { ...to, check_in_date: from.check_out_date };
    stays[index + 1] = withNights(arrived, from.check_out_date);
  }
  return { stays, records };
}

function planDeparture(data: TripCreationData, settings: TripScheduleSettings, plan: Plan): Plan {
  const departure = returnDepartureOf(data);
  const last = plan.stays.at(-1);
  if (!last || !departure.time) {
    return plan;
  }
  const pickup =
    data.departureTransferOverride && data.departureTransferTime
      ? lastBefore(departure, data.departureTransferTime)
      : automaticPickupOf(data, settings);
  const record = recordOf({
    from: hotelName(last, plan.stays.length - 1),
    to: data.terugvlucht[0].departure_airport,
    leg: { kind: 'departure' },
    at: pickup,
  });
  return {
    stays: [...plan.stays.slice(0, -1), withCheckOutBefore(last, pickup, settings)],
    records: [...plan.records, record],
  };
}

/** The trip with every date and time filled in that follows from what the organizer entered. */
export function plannedTrip(
  entered: TripCreationData,
  settings: TripScheduleSettings,
): TripCreationData {
  const data = withTripDates(entered);
  const arrival = planArrival(data, settings);
  const intercity = planIntercity(data, settings, arrival);
  const { stays, records } = planDeparture(data, settings, intercity);
  return { ...data, cities: stays, transport: records };
}
