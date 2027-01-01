// Dates and times the trip wizard fills in from the flights, the nights and the transport legs:
// transfers, first hotel nights, check-ins and check-outs. Pure functions of the wizard's form data.

import { arrivalDateOf } from '@/lib/utils/flight-dates';
import { hotelNightStart, proposedFirstNight } from '@/lib/utils/hotel-night';
import { addDaysToDateOnly } from '@/lib/utils/time-zone/date-only';
import { stayRouteName } from '@/lib/utils/upgrade-hotels';

import type { FlightSegmentData } from '@/lib/types';
import type { Landing } from '@/lib/utils/hotel-night';
import type { TripType } from '@/lib/utils/trip-type';

export interface TripCreationData {
  // Step 1: Basic trip info
  trip_type: TripType;
  trip_name: string;
  start_date: string;
  end_date: string;
  lead_guide_id: string;
  city_count: number;
  /** Card #854: first hotel night the organizer chose for the first city; empty = the proposal. */
  firstNightChoice?: string;

  // Step 2: Cities and hotels (now part of timeline)
  cities: Array<{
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
    nights: number; // Aantal nachten
    check_in_time_override?: boolean; // Of gebruiker tijd heeft aangepast
    check_out_time_override?: boolean;
  }>;

  // Step 3: Outbound flight - Nu arrays van segmenten!
  heenvlucht: FlightSegmentData[];

  // Step 4: Return flight - Nu arrays van segmenten!
  terugvlucht: FlightSegmentData[];

  // Step 5: Transport (now part of timeline)
  transport: Array<{
    route_name: string;
    transport_type: string;
    transport_date: string;
    transport_time: string;
  }>;

  // Transport modes tussen steden (voor trein generator)
  transportModes: Array<{
    mode: 'bus' | 'train' | '';
    trainDepartureTime?: string; // Alleen voor trein
    busDepartureTime?: string; // Alleen voor bus
  }>;

  // Airport transfer tijden (aanpasbaar)
  arrivalTransferTime: string;
  arrivalTransferOverride: boolean;
  departureTransferTime: string;
  departureTransferOverride: boolean;
}

function addDaysToDate(dateStr: string, days: number): string {
  return addDaysToDateOnly(dateStr, days) ?? '';
}

function calculateDateTime(
  baseDate: string,
  baseTime: string,
  hoursToAdd: number,
): { date: string; time: string } {
  if (!baseDate || !baseTime) {
    return { date: baseDate, time: baseTime };
  }
  const [year, month, day] = baseDate.split('-').map(Number);
  const [hours, minutes] = baseTime.split(':').map(Number);
  // Flight times are airport times: UTC has no clock change that could move them.
  const dateObj = new Date(Date.UTC(year, month - 1, day, hours + hoursToAdd, minutes));
  const newYear = dateObj.getUTCFullYear();
  const newMonth = String(dateObj.getUTCMonth() + 1).padStart(2, '0');
  const newDay = String(dateObj.getUTCDate()).padStart(2, '0');
  const newHours = String(dateObj.getUTCHours()).padStart(2, '0');
  const newMinutes = String(dateObj.getUTCMinutes()).padStart(2, '0');
  return {
    date: `${newYear}-${newMonth}-${newDay}`,
    time: `${newHours}:${newMinutes}`,
  };
}

const DEFAULT_NIGHTS = 3;

/** A stay ends the entered nights after its first hotel night. */
function withCheckOutDate(city: CityData): CityData {
  const nights = city.nights > 0 ? city.nights : DEFAULT_NIGHTS;
  return { ...city, check_out_date: addDaysToDate(hotelNightStart(city), nights) };
}

// --- Transport record helpers ---

interface TransportRecord {
  route_name: string;
  transport_type: string;
  transport_date: string;
  transport_time: string;
}

interface CityData {
  city: string;
  hotel_name: string;
  first_night_date?: string;
  check_in_date: string;
  check_out_date: string;
  check_in_time: string;
  check_out_time: string;
  nights: number;
  check_in_time_override?: boolean;
  check_out_time_override?: boolean;
}

interface BusTransportInput {
  fromCity: CityData;
  toCity: CityData;
  cityIndex: number;
  busDate: string;
  busDepartureTime: string;
}

interface TrainTransportInput {
  fromCity: CityData;
  toCity: CityData;
  cityIndex: number;
  busDate: string;
  trainDepartureTime: string;
}

interface CityBuildResult {
  transportRecords: TransportRecord[];
  updatedFromCity: Partial<CityData> | null;
  updatedToCity: CityData | null;
}

function buildBusTransportSegment(input: BusTransportInput): CityBuildResult {
  const { fromCity, toCity, cityIndex, busDate, busDepartureTime } = input;
  const transportRecords: TransportRecord[] = [];
  const updatedFromCity: Partial<CityData> | null = fromCity.check_out_time_override
    ? null
    : { check_out_time: busDepartureTime };

  transportRecords.push({
    route_name: `${stayRouteName(fromCity, `Hotel Stad ${cityIndex + 1}`)} > ${stayRouteName(toCity, `Hotel Stad ${cityIndex + 2}`)}`,
    transport_type: 'Bus',
    transport_date: busDate,
    transport_time: busDepartureTime,
  });

  const hotel2CheckInResult = calculateDateTime(busDate, busDepartureTime, 8);
  const updatedToCity: CityData = {
    ...toCity,
    check_in_date: hotel2CheckInResult.date,
    check_in_time: toCity.check_in_time_override ? toCity.check_in_time : hotel2CheckInResult.time,
    check_out_time: toCity.check_out_time_override ? toCity.check_out_time : '',
  };

  return { transportRecords, updatedFromCity, updatedToCity };
}

interface TrainRecordInput {
  fromCity: CityData;
  toCity: CityData;
  cityIndex: number;
  busDate: string;
  trainDepartureTime: string;
}

function buildTrainTransportRecords(input: TrainRecordInput): TransportRecord[] {
  const { fromCity, toCity, cityIndex, busDate, trainDepartureTime } = input;
  const bus1Result = calculateDateTime(busDate, trainDepartureTime, -3);
  const bus2Result = calculateDateTime(busDate, trainDepartureTime, 3);
  const fromLabel = stayRouteName(fromCity, `Hotel Stad ${cityIndex + 1}`);
  const toLabel = stayRouteName(toCity, `Hotel Stad ${cityIndex + 2}`);
  return [
    {
      route_name: `${fromLabel} > Station ${fromCity.city || `Stad ${cityIndex + 1}`}`,
      transport_type: 'Bus',
      transport_date: bus1Result.date,
      transport_time: bus1Result.time,
    },
    {
      route_name: `Station ${fromCity.city} > Station ${toCity.city}`,
      transport_type: 'Trein',
      transport_date: busDate,
      transport_time: trainDepartureTime,
    },
    {
      route_name: `Station ${toCity.city || `Stad ${cityIndex + 2}`} > ${toLabel}`,
      transport_type: 'Bus',
      transport_date: bus2Result.date,
      transport_time: bus2Result.time,
    },
  ];
}

function buildUpdatedToCityForTrain(
  toCity: CityData,
  busDate: string,
  trainDepartureTime: string,
): CityData {
  const hotel2CheckIn = calculateDateTime(busDate, trainDepartureTime, 4);
  return {
    ...toCity,
    check_in_date: hotel2CheckIn.date,
    check_in_time: toCity.check_in_time_override ? toCity.check_in_time : hotel2CheckIn.time,
    check_out_time: toCity.check_out_time_override ? toCity.check_out_time : '',
  };
}

function buildTrainTransportSegment(input: TrainTransportInput): CityBuildResult {
  const { fromCity, toCity, cityIndex, busDate, trainDepartureTime } = input;
  const bus1Result = calculateDateTime(busDate, trainDepartureTime, -3);
  const updatedFromCity: Partial<CityData> | null = fromCity.check_out_time_override
    ? null
    : { check_out_time: bus1Result.time };
  const transportRecords = buildTrainTransportRecords({
    fromCity,
    toCity,
    cityIndex,
    busDate,
    trainDepartureTime,
  });
  const updatedToCity = buildUpdatedToCityForTrain(toCity, busDate, trainDepartureTime);
  return { transportRecords, updatedFromCity, updatedToCity };
}

/** The local day a segment lands; a segment without its own date departs on the trip date. */
function landingDateOf(segment: FlightSegmentData, tripDate: string): string {
  const departureDate = segment.flight_date || tripDate;
  return arrivalDateOf({ ...segment, departure_date: departureDate }) ?? departureDate;
}

/** The day a newly added segment departs: when the previous one lands, else the trip date. */
export function nextSegmentDate(flights: FlightSegmentData[], tripDate: string): string {
  const lastFlight = flights[flights.length - 1];
  return lastFlight ? landingDateOf(lastFlight, tripDate) : tripDate;
}

/**
 * The segments of a journey after an edit. A segment that departed on the day the previous one
 * landed keeps doing so; any other date is the organizer's own and stays.
 */
export function withFollowingSegmentDates(
  before: FlightSegmentData[],
  after: FlightSegmentData[],
  tripDate: string,
): FlightSegmentData[] {
  const result: FlightSegmentData[] = [];
  after.forEach((segment, index) => {
    const previous = before[index - 1];
    const isFollowing = previous && segment.flight_date === landingDateOf(previous, tripDate);
    result.push(
      isFollowing ? { ...segment, flight_date: nextSegmentDate(result, tripDate) } : segment,
    );
  });
  return result;
}

/** When the outbound journey lands, on the local clock of the arrival airport. */
export function outboundLandingOf(data: TripCreationData): Landing {
  const lastSegment = data.heenvlucht[data.heenvlucht.length - 1];
  return { date: landingDateOf(lastSegment, data.start_date), time: lastSegment.arrival_time };
}

function minutesOfDay(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function resolveArrivalTransferDateTime(
  arrivalTime: string,
  arrivalDate: string,
  overrideTime: string,
): { time: string; date: string } {
  const isNextDay = minutesOfDay(overrideTime) < minutesOfDay(arrivalTime);
  return {
    time: overrideTime,
    date: isNextDay ? addDaysToDate(arrivalDate, 1) : arrivalDate,
  };
}

function applyFirstHotelCheckIn(
  newData: TripCreationData,
  transferDate: string,
  transferTime: string,
): void {
  if (!newData.cities[0]) {
    return;
  }
  const hotel1CheckIn = calculateDateTime(transferDate, transferTime, 2);
  newData.cities[0] = withCheckOutDate({
    ...newData.cities[0],
    check_in_date: hotel1CheckIn.date,
    check_in_time: newData.cities[0].check_in_time_override
      ? newData.cities[0].check_in_time
      : hotel1CheckIn.time,
    check_out_time: newData.cities[0].check_out_time_override
      ? newData.cities[0].check_out_time
      : '',
  });
}

function applyArrivalTransferStep(
  prev: TripCreationData,
  newData: TripCreationData,
  transportRecords: TransportRecord[],
): void {
  const lastSegment = prev.heenvlucht[prev.heenvlucht.length - 1];
  const { date: arrivalDate, time: arrivalTime } = outboundLandingOf(prev);
  const autoTransfer = calculateDateTime(arrivalDate, arrivalTime, 1);

  const hasOverride = prev.arrivalTransferOverride && prev.arrivalTransferTime;
  const resolved = hasOverride
    ? resolveArrivalTransferDateTime(arrivalTime, arrivalDate, prev.arrivalTransferTime)
    : autoTransfer;

  if (!hasOverride) {
    newData.arrivalTransferTime = autoTransfer.time;
  }

  transportRecords.push({
    route_name: `${lastSegment.arrival_airport} > ${stayRouteName(prev.cities[0], 'Hotel Stad 1')}`,
    transport_type: 'Bus',
    transport_date: resolved.date,
    transport_time: resolved.time,
  });

  applyFirstHotelCheckIn(newData, resolved.date, resolved.time);
}

interface CityPairTransportInput {
  transportMode: {
    mode: 'bus' | 'train' | '';
    trainDepartureTime?: string;
    busDepartureTime?: string;
  };
  fromCity: CityData;
  toCity: CityData;
  cityIndex: number;
  busDate: string;
  newData: TripCreationData;
  transportRecords: TransportRecord[];
}

function applyTransportModeForCityPair(input: CityPairTransportInput): void {
  const { transportMode, fromCity, toCity, cityIndex, busDate, newData, transportRecords } = input;
  let result: CityBuildResult | null = null;
  if (transportMode.mode === 'bus' && transportMode.busDepartureTime) {
    result = buildBusTransportSegment({
      fromCity,
      toCity,
      cityIndex,
      busDate,
      busDepartureTime: transportMode.busDepartureTime,
    });
  } else if (transportMode.mode === 'train' && transportMode.trainDepartureTime) {
    result = buildTrainTransportSegment({
      fromCity,
      toCity,
      cityIndex,
      busDate,
      trainDepartureTime: transportMode.trainDepartureTime,
    });
  }
  if (!result) {
    return;
  }
  transportRecords.push(...result.transportRecords);
  if (result.updatedFromCity && newData.cities[cityIndex]) {
    newData.cities[cityIndex] = { ...newData.cities[cityIndex], ...result.updatedFromCity };
  }
  if (result.updatedToCity) {
    // The next city's first hotel night is the day the guests leave the previous one.
    newData.cities[cityIndex + 1] = withCheckOutDate({
      ...result.updatedToCity,
      first_night_date: fromCity.check_out_date,
    });
  }
}

function applyInterCityTransportStep(
  prev: TripCreationData,
  newData: TripCreationData,
  transportRecords: TransportRecord[],
): void {
  for (let cityIndex = 0; cityIndex < prev.city_count - 1; cityIndex++) {
    const transportMode = prev.transportModes[cityIndex] || { mode: '' };
    const fromCity = newData.cities[cityIndex];
    const toCity = newData.cities[cityIndex + 1];
    if (!fromCity || !toCity) {
      continue;
    }

    const busDate = fromCity.check_out_date || addDaysToDate(prev.start_date, (cityIndex + 1) * 3);

    applyTransportModeForCityPair({
      transportMode,
      fromCity,
      toCity,
      cityIndex,
      busDate,
      newData,
      transportRecords,
    });
  }
}

// The time only: the check-out date stays the first hotel night plus the entered nights.
function updateLastCityCheckOut(
  newData: TripCreationData,
  lastCityIndex: number,
  finalDepartureTime: string,
): void {
  const lastCityEntry = newData.cities[lastCityIndex];
  if (lastCityEntry && !lastCityEntry.check_out_time_override) {
    lastCityEntry.check_out_time = finalDepartureTime;
  }
}

/** The last day on which the chosen clock time still falls before the flight leaves. */
function lastPickupDate(departureDate: string, departureTime: string, pickupTime: string): string {
  if (minutesOfDay(pickupTime) < minutesOfDay(departureTime)) {
    return departureDate;
  }
  return addDaysToDateOnly(departureDate, -1) ?? departureDate;
}

const PICKUP_HOURS_BEFORE_DEPARTURE = 7;

/** The first return segment, the day it leaves and the automatic pickup for it. */
export function returnJourneyOf(data: TripCreationData) {
  const flight = data.terugvlucht[0];
  const departureDate = flight.flight_date || data.end_date;
  const hours = -PICKUP_HOURS_BEFORE_DEPARTURE;
  const pickup = calculateDateTime(departureDate, flight.departure_time, hours);
  return { flight, departureDate, pickup };
}

function applyDepartureTransferStep(
  prev: TripCreationData,
  newData: TripCreationData,
  transportRecords: TransportRecord[],
): void {
  const lastCityIndex = prev.city_count - 1;
  const lastCity = prev.cities[lastCityIndex];
  if (!lastCity) {
    return;
  }

  const { flight: firstTerugvlucht, departureDate, pickup } = returnJourneyOf(prev);
  const finalDepartureTime = prev.departureTransferOverride
    ? prev.departureTransferTime
    : pickup.time;
  const finalDepartureDate = prev.departureTransferOverride
    ? lastPickupDate(departureDate, firstTerugvlucht.departure_time, finalDepartureTime)
    : pickup.date;

  if (!prev.departureTransferOverride) {
    newData.departureTransferTime = pickup.time;
  }

  const lastCityLabel = stayRouteName(lastCity, `Hotel Stad ${lastCityIndex + 1}`);
  transportRecords.push({
    route_name: `${lastCityLabel} > ${firstTerugvlucht.departure_airport}`,
    transport_type: 'Bus',
    transport_date: finalDepartureDate,
    transport_time: finalDepartureTime,
  });

  updateLastCityCheckOut(newData, lastCityIndex, finalDepartureTime);
}

/** The organizer's choice, else the proposal from the landing and the organization's limit. */
export function firstHotelNightOf(data: TripCreationData, cutoff: string | undefined): string {
  return data.firstNightChoice || proposedFirstNight(outboundLandingOf(data), cutoff);
}

function applyFirstHotelNight(newData: TripCreationData, cutoff: string | undefined): void {
  if (newData.cities[0]) {
    newData.cities[0].first_night_date = firstHotelNightOf(newData, cutoff);
  }
}

export function applyLogisticsToFormData(
  prev: TripCreationData,
  firstNightCutoff?: string,
): TripCreationData {
  const newData: TripCreationData = { ...prev, cities: prev.cities.map((city) => ({ ...city })) };
  const transportRecords: TransportRecord[] = [];

  applyFirstHotelNight(newData, firstNightCutoff);
  applyArrivalTransferStep(prev, newData, transportRecords);
  applyInterCityTransportStep(prev, newData, transportRecords);
  applyDepartureTransferStep(prev, newData, transportRecords);

  newData.transport = transportRecords;
  return newData;
}
