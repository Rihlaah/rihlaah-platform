// Dates and times the trip wizard fills in from the flights, the nights and the transport legs:
// transfers, hotel check-ins and check-outs. Pure functions of the wizard's form data.

import { arrivalDateOf } from '@/lib/utils/flight-dates';
import { addDaysToDateOnly } from '@/lib/utils/time-zone/date-only';
import { stayRouteName } from '@/lib/utils/upgrade-hotels';

import type { FlightSegmentData } from '@/lib/types';
import type { TripType } from '@/lib/utils/trip-type';

export interface TripCreationData {
  // Step 1: Basic trip info
  trip_type: TripType;
  trip_name: string;
  start_date: string;
  end_date: string;
  lead_guide_id: string;
  city_count: number;

  // Step 2: Cities and hotels (now part of timeline)
  cities: Array<{
    city: string;
    hotel_name: string;
    /** Card #801: undefined = no upgrade hotel row; '' = the row has no hotel yet. */
    upgrade_hotel_name?: string;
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
  if (!dateStr) {
    return '';
  }
  const date = new Date(dateStr);
  date.setDate(date.getDate() + days);
  return date.toISOString().split('T')[0];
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
  const dateObj = new Date(year, month - 1, day, hours, minutes, 0, 0);
  dateObj.setHours(dateObj.getHours() + hoursToAdd);
  const newYear = dateObj.getFullYear();
  const newMonth = String(dateObj.getMonth() + 1).padStart(2, '0');
  const newDay = String(dateObj.getDate()).padStart(2, '0');
  const newHours = String(dateObj.getHours()).padStart(2, '0');
  const newMinutes = String(dateObj.getMinutes()).padStart(2, '0');
  return {
    date: `${newYear}-${newMonth}-${newDay}`,
    time: `${newHours}:${newMinutes}`,
  };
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
  const nights = toCity.nights > 0 ? toCity.nights : 3;
  const updatedToCity: CityData = {
    ...toCity,
    check_in_date: hotel2CheckInResult.date,
    check_in_time: toCity.check_in_time_override ? toCity.check_in_time : hotel2CheckInResult.time,
    check_out_date: addDaysToDate(hotel2CheckInResult.date, nights),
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
  const nights = toCity.nights > 0 ? toCity.nights : 3;
  return {
    ...toCity,
    check_in_date: hotel2CheckIn.date,
    check_in_time: toCity.check_in_time_override ? toCity.check_in_time : hotel2CheckIn.time,
    check_out_date: addDaysToDate(hotel2CheckIn.date, nights),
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

function resolveArrivalTransferDateTime(
  arrivalTime: string,
  arrivalDate: string,
  overrideTime: string,
): { time: string; date: string } {
  const [flightH, flightM] = arrivalTime.split(':').map(Number);
  const [transH, transM] = overrideTime.split(':').map(Number);
  const isNextDay = transH * 60 + transM < flightH * 60 + flightM;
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
  const nights = newData.cities[0].nights > 0 ? newData.cities[0].nights : 3;
  newData.cities[0] = {
    ...newData.cities[0],
    check_in_date: hotel1CheckIn.date,
    check_in_time: newData.cities[0].check_in_time_override
      ? newData.cities[0].check_in_time
      : hotel1CheckIn.time,
    check_out_date: addDaysToDate(hotel1CheckIn.date, nights),
    check_out_time: newData.cities[0].check_out_time_override
      ? newData.cities[0].check_out_time
      : '',
  };
}

function applyArrivalTransferStep(
  prev: TripCreationData,
  newData: TripCreationData,
  transportRecords: TransportRecord[],
): void {
  const lastSegment = prev.heenvlucht[prev.heenvlucht.length - 1];
  const arrivalTime = lastSegment.arrival_time;
  const arrivalDate = landingDateOf(lastSegment, prev.start_date);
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
    newData.cities[cityIndex + 1] = result.updatedToCity;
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

interface LastCityCheckOutInput {
  newData: TripCreationData;
  lastCityIndex: number;
  finalDepartureTime: string;
  finalDepartureDate: string;
}

function updateLastCityCheckOut(input: LastCityCheckOutInput): void {
  const { newData, lastCityIndex, finalDepartureTime, finalDepartureDate } = input;
  const lastCityEntry = newData.cities[lastCityIndex];
  if (!lastCityEntry || lastCityEntry.check_out_time_override) {
    return;
  }
  lastCityEntry.check_out_time = finalDepartureTime;
  if (lastCityEntry.check_out_date !== finalDepartureDate) {
    lastCityEntry.check_out_date = finalDepartureDate;
  }
}

function minutesOfDay(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/** The last day on which the chosen clock time still falls before the flight leaves. */
function lastPickupDate(departureDate: string, departureTime: string, pickupTime: string): string {
  if (minutesOfDay(pickupTime) < minutesOfDay(departureTime)) {
    return departureDate;
  }
  return addDaysToDateOnly(departureDate, -1) ?? departureDate;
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

  const firstTerugvlucht = prev.terugvlucht[0];
  const departureDate = firstTerugvlucht.flight_date || prev.end_date;
  const pickupResult = calculateDateTime(departureDate, firstTerugvlucht.departure_time, -7);
  const finalDepartureTime = prev.departureTransferOverride
    ? prev.departureTransferTime
    : pickupResult.time;
  const finalDepartureDate = prev.departureTransferOverride
    ? lastPickupDate(departureDate, firstTerugvlucht.departure_time, finalDepartureTime)
    : pickupResult.date;

  if (!prev.departureTransferOverride) {
    newData.departureTransferTime = pickupResult.time;
  }

  const lastCityLabel = stayRouteName(lastCity, `Hotel Stad ${lastCityIndex + 1}`);
  transportRecords.push({
    route_name: `${lastCityLabel} > ${firstTerugvlucht.departure_airport}`,
    transport_type: 'Bus',
    transport_date: finalDepartureDate,
    transport_time: finalDepartureTime,
  });

  updateLastCityCheckOut({ newData, lastCityIndex, finalDepartureTime, finalDepartureDate });
}

export function applyLogisticsToFormData(prev: TripCreationData): TripCreationData {
  const newData: TripCreationData = { ...prev, cities: prev.cities.map((city) => ({ ...city })) };
  const transportRecords: TransportRecord[] = [];

  applyArrivalTransferStep(prev, newData, transportRecords);
  applyInterCityTransportStep(prev, newData, transportRecords);
  applyDepartureTransferStep(prev, newData, transportRecords);

  newData.transport = transportRecords;
  return newData;
}
