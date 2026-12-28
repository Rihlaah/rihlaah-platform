'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { Bus, Clock, Edit2, Hotel, MapPin, Plane, Train } from 'lucide-react';

import { lookupFlightAction } from '@/lib/actions/flight-lookup';
import { isUnauthorizedFailure } from '@/lib/auth/session-guard';
import { guideService, tripService } from '@/lib/database';
import { todayInTimeZone } from '@/lib/helpers/trip-archive';
import {
  accommodationLinkPayload,
  cityOptions,
  hotelOptions,
} from '@/lib/utils/accommodation-options';
import {
  airlineOptions,
  airportLabel,
  airportOptions,
  matchAirlineIdByName,
  matchAirportIdByLabel,
  nonEmptyFlightReferenceIds,
  withPlaceholderOption,
} from '@/lib/utils/flight-options';
import {
  flightZonePayload,
  zonePatchForAirport,
  zonePatchFromLookup,
} from '@/lib/utils/flight-zones';
import {
  HAJJ_TRIP_TYPE,
  requestedTripType,
  TRIP_TYPE_PARAM,
  UMRAH_TRIP_TYPE,
} from '@/lib/utils/trip-type';
import { stayRouteName } from '@/lib/utils/upgrade-hotels';
import TripTypeField from '@/components/hajj/trips/TripTypeField';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import FlightZoneField from '@/components/organizer/FlightZoneField';
import StayUpgradeHotels from '@/components/organizer/upgrade-hotel/StayUpgradeHotels';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import {
  useActiveAccommodations,
  useActiveAirlines,
  useActiveAirports,
  useActiveCities,
} from '@/hooks/queries/useReferenceData';
import { useCreateTrip } from '@/hooks/queries/useTrips';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';
import { useLeftToRight } from '@/hooks/useMoney';
import { useSessionGuard } from '@/hooks/useSessionGuard';

import { isStep1Complete, toLeadGuideId } from './step1-fields';
import { resolveSubmitError } from './submit-error';
import { resolveTripDateError } from './trip-date-error';

import type { StayRow } from '@/components/organizer/upgrade-hotel/StayUpgradeHotels';
import type { Translate } from '@/lib/i18n/translate';
import type { FlightData } from '@/lib/services/flight/flight-lookup-service';
import type {
  Airline,
  Airport,
  FlightSegmentData,
  Guide,
  TripFlightWritePayload,
  TripFormData,
} from '@/lib/types';
import type { TripType } from '@/lib/utils/trip-type';

interface TripCreationData {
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

// --- Pure utility functions (module-level, no component state) ---

function formatTime(timeStr: string): string {
  if (!timeStr) {
    return '';
  }
  return timeStr;
}

function convertDateToYYYYMMDD(dateString: string): string {
  if (!dateString) {
    return '';
  }
  if (dateString.match(/^\d{4}-\d{2}-\d{2}$/)) {
    return dateString;
  }
  const parts = dateString.split('-');
  if (parts.length === 3) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }
  return dateString;
}

function addDaysToDate(dateStr: string, days: number): string {
  if (!dateStr) {
    return '';
  }
  const date = new Date(dateStr);
  date.setDate(date.getDate() + days);
  return date.toISOString().split('T')[0];
}

function addHoursToTime(timeStr: string, hours: number): string {
  if (!timeStr) {
    return '';
  }
  const [hoursStr, minutesStr] = timeStr.split(':').map(Number);
  const date = new Date();
  date.setHours(hoursStr + hours, minutesStr, 0, 0);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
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

function generateRouteString(segments: FlightSegmentData[]): string {
  if (!segments || segments.length === 0) {
    return '';
  }
  if (segments.length === 1) {
    return `${segments[0].departure_airport} → ${segments[0].arrival_airport}`;
  }
  const allAirports = [
    segments[0].departure_airport,
    ...segments.map((seg) => seg.arrival_airport),
  ];
  return allAirports.join(' → ');
}

function generateFlightDetails(segments: FlightSegmentData[]): string {
  if (!segments || segments.length === 0) {
    return '';
  }
  if (segments.length === 1) {
    const seg = segments[0];
    return `${seg.flight_number || 'N/A'} (${seg.departure_airport?.split(' - ')[0] || ''}-${seg.arrival_airport?.split(' - ')[0] || ''})`;
  }
  return segments
    .map((seg) => {
      const dep = seg.departure_airport?.split(' - ')[0] || '';
      const arr = seg.arrival_airport?.split(' - ')[0] || '';
      return `${seg.flight_number || 'N/A'} (${dep}-${arr})`;
    })
    .join(' • ');
}

// Safe field readers for the logistics-effect dependency list below: keeping
// the optional-chaining lookups inside a helper (rather than inline in the
// dependency array) is what keeps NieuweReisPage's own complexity down.
function getLastFlightSegmentValue<K extends keyof FlightSegmentData>(
  segments: FlightSegmentData[],
  field: K,
): FlightSegmentData[K] | undefined {
  return segments[segments.length - 1]?.[field];
}

function getFirstFlightSegmentValue<K extends keyof FlightSegmentData>(
  segments: FlightSegmentData[],
  field: K,
): FlightSegmentData[K] | undefined {
  return segments[0]?.[field];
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

// --- Trip submission helpers ---

function generateTripCode(): string {
  const now = new Date();
  const timestamp = now.getTime().toString().slice(-6);
  return `UMR${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}${timestamp}`;
}

function calculateTripDays(start_date: string, end_date: string): number {
  const startDate = new Date(start_date);
  const endDate = new Date(end_date);
  return Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)) + 1;
}

// A segment without its own date departs on the trip's start (heen) or end
// (terug) date: the same default the date input shows.
function defaultFlightDate(
  tripDates: Pick<TripFormData, 'start_date' | 'end_date'>,
  direction: 'heen' | 'terug',
): string {
  return direction === 'heen' ? tripDates.start_date : tripDates.end_date;
}

interface FlightPayloadPosition {
  direction: 'heen' | 'terug';
  legIndex: number;
  fallbackDate: string;
}

// The airport/airline text columns are never sent: a database trigger derives
// them from the reference ids. An unselected id is omitted rather than nulled.
function buildFlightPayload(
  segment: FlightSegmentData,
  { direction, legIndex, fallbackDate }: FlightPayloadPosition,
): TripFlightWritePayload {
  return {
    flight_type: direction,
    leg_order: legIndex + 1,
    connection_type: segment.flight_type === 'Direct' ? 'direct' : 'met_overstap',
    flight_number: segment.flight_number,
    departure_time: segment.departure_time,
    arrival_time: segment.arrival_time,
    departure_date: segment.flight_date || fallbackDate,
    ...flightZonePayload(segment),
    ...nonEmptyFlightReferenceIds(segment),
  };
}

function isFlightSegmentEmpty(segment: FlightSegmentData): boolean {
  return (
    !segment.flight_number &&
    !segment.airline_id &&
    !segment.departure_time &&
    !segment.arrival_time &&
    !segment.departure_airport_id &&
    !segment.arrival_airport_id
  );
}

function isFlightSegmentComplete(segment: FlightSegmentData): boolean {
  // flight_date is intentionally not checked: it is an optional per-segment
  // override of the trip-level start_date/end_date (already required by
  // step 1). The date input falls back to the trip date for display, and
  // the "Haal op" flow does not write flight_date onto the segment.
  return Boolean(
    segment.flight_number.trim() &&
    segment.flight_type &&
    segment.departure_airport_id &&
    segment.arrival_airport_id &&
    segment.departure_time &&
    segment.arrival_time &&
    segment.airline_id,
  );
}

function areAllFlightSegmentsComplete(segments: FlightSegmentData[]): boolean {
  return segments.length > 0 && segments.every(isFlightSegmentComplete);
}

function isCityStayComplete(city: TripCreationData['cities'][number]): boolean {
  return Boolean(city.city && city.hotel_name && city.nights > 0 && city.upgrade_hotel_name !== '');
}

function areAllCityStaysComplete(formData: TripCreationData): boolean {
  const activeCities = formData.cities.slice(0, formData.city_count);
  return activeCities.length === formData.city_count && activeCities.every(isCityStayComplete);
}

function isTransportLegComplete(leg: TripCreationData['transportModes'][number]): boolean {
  if (leg.mode === 'bus') {
    return Boolean(leg.busDepartureTime);
  }
  if (leg.mode === 'train') {
    return Boolean(leg.trainDepartureTime);
  }
  return false;
}

function areAllTransportLegsComplete(formData: TripCreationData): boolean {
  const legCount = Math.max(formData.city_count - 1, 0);
  const legs = formData.transportModes.slice(0, legCount);
  return legs.length === legCount && legs.every(isTransportLegComplete);
}

function isStepComplete(step: number, formData: TripCreationData): boolean {
  if (step === 1) {
    return isStep1Complete(formData);
  }
  if (step === 2) {
    return areAllFlightSegmentsComplete(formData.heenvlucht);
  }
  if (step === 3) {
    return areAllFlightSegmentsComplete(formData.terugvlucht);
  }
  if (step === 4) {
    return areAllCityStaysComplete(formData);
  }
  if (step === 5) {
    return areAllTransportLegsComplete(formData);
  }
  return true;
}

function findFirstIncompleteStep(upToStep: number, formData: TripCreationData): number | null {
  for (let step = 1; step <= upToStep; step++) {
    if (!isStepComplete(step, formData)) {
      return step;
    }
  }
  return null;
}

function buildIncompleteStepMessage(step: number, translate: Translate): string {
  return translate('incompleteStep', { step, stepName: translate(`steps.${step}`) });
}

/** The first blocking error up to `upToStep`: an incomplete step, else a past end date. */
function findWizardError(
  upToStep: number,
  formData: TripCreationData,
  translators: { create: Translate; refusals: Translate },
): string | null {
  const incompleteStep = findFirstIncompleteStep(upToStep, formData);
  if (incompleteStep !== null) {
    return buildIncompleteStepMessage(incompleteStep, translators.create);
  }
  return resolveTripDateError(formData.end_date, new Date(), translators.refusals);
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
  const arrivalDate = lastSegment.flight_date || prev.start_date;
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
  const finalDepartureDate = prev.departureTransferOverride ? departureDate : pickupResult.date;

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

function applyLogisticsToFormData(prev: TripCreationData): TripCreationData {
  const newData: TripCreationData = { ...prev, cities: prev.cities.map((city) => ({ ...city })) };
  const transportRecords: TransportRecord[] = [];

  applyArrivalTransferStep(prev, newData, transportRecords);
  applyInterCityTransportStep(prev, newData, transportRecords);
  applyDepartureTransferStep(prev, newData, transportRecords);

  newData.transport = transportRecords;
  return newData;
}

// --- Sub-components for Step 5 timeline ---

interface TrainGeneratorPreviewProps {
  trainDepartureTime: string;
}

function TrainGeneratorPreview({ trainDepartureTime }: TrainGeneratorPreviewProps) {
  const translate = useTranslations('trips.create.transport');
  if (!trainDepartureTime) {
    return <p className="text-sm text-blue-600 italic">{translate('fillDepartureFirst')}</p>;
  }
  return (
    <>
      <div className="flex items-center gap-2">
        <Bus className="h-5 w-5" />
        <span dir="auto">
          {translate('stepBusToStation', { time: addHoursToTime(trainDepartureTime, -3) })}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <Train className="h-5 w-5" />
        <span dir="auto">{translate('stepTrain', { time: trainDepartureTime })}</span>
      </div>
      <div className="flex items-center gap-2">
        <Bus className="h-5 w-5" />
        <span dir="auto">
          {translate('stepBusToHotel', { time: addHoursToTime(trainDepartureTime, 3) })}
        </span>
      </div>
    </>
  );
}

interface TransportConnectorProps {
  cityIndex: number;
  city: TripCreationData['cities'][number];
  nextCity: TripCreationData['cities'][number] | undefined;
  transportMode: TripCreationData['transportModes'][number];
  onModeChange: (index: number, mode: 'bus' | 'train' | '', time?: string) => void;
}

const TRANSPORT_MODE_ACTIVE_CLASS = 'border-yellow-400 bg-yellow-50 text-yellow-700';
const TRANSPORT_MODE_INACTIVE_CLASS = 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50';

interface TransportModeButtonsProps {
  cityIndex: number;
  isBusActive: boolean;
  isTrainActive: boolean;
  onModeChange: (index: number, mode: 'bus' | 'train' | '', time?: string) => void;
}

function TransportModeButtons({
  cityIndex,
  isBusActive,
  isTrainActive,
  onModeChange,
}: TransportModeButtonsProps) {
  const translate = useTranslations('trips.create.transport');
  return (
    <div className="mb-4 flex gap-4">
      <button
        type="button"
        onClick={() => onModeChange(cityIndex, 'bus', '')}
        className={`flex-1 rounded-lg border-2 px-4 py-3 text-lg transition-colors ${isBusActive ? TRANSPORT_MODE_ACTIVE_CLASS : TRANSPORT_MODE_INACTIVE_CLASS}`}
      >
        <Bus className="mx-auto mb-1 h-6 w-6" />
        {translate('bus')}
      </button>
      <button
        type="button"
        onClick={() => onModeChange(cityIndex, 'train', '')}
        className={`flex-1 rounded-lg border-2 px-4 py-3 text-lg transition-colors ${isTrainActive ? TRANSPORT_MODE_ACTIVE_CLASS : TRANSPORT_MODE_INACTIVE_CLASS}`}
      >
        <Train className="mx-auto mb-1 h-6 w-6" />
        {translate('train')}
      </button>
    </div>
  );
}

function resolveCityLabel(
  city: TransportConnectorProps['city'],
  cityNumber: number,
  translate: Translate,
): string {
  return city.hotel_name || city.city || translate('cityFallback', { number: cityNumber });
}

function resolveTransportTime(transportMode: TransportConnectorProps['transportMode']): string {
  if (transportMode?.mode === 'train') {
    return transportMode?.trainDepartureTime || '';
  }
  return transportMode?.busDepartureTime || '';
}

function TransportConnectorCard({
  cityIndex,
  city,
  nextCity,
  transportMode,
  onModeChange,
}: TransportConnectorProps) {
  const translate = useTranslations('trips.create.transport');
  const isolate = useLeftToRight();
  const fromLabel = resolveCityLabel(city, cityIndex + 1, translate);
  const toLabel = nextCity
    ? resolveCityLabel(nextCity, cityIndex + 2, translate)
    : translate('cityFallback', { number: cityIndex + 2 });
  const isBusActive = transportMode?.mode === 'bus';
  const isTrainActive = transportMode?.mode === 'train';
  const currentTime = resolveTransportTime(transportMode);

  return (
    <div className="relative flex items-start gap-6">
      <div className="relative z-10 flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-gray-200">
        <Bus className="h-6 w-6 text-gray-600" />
      </div>
      <div className="flex-1 pt-2">
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
          <label className="mb-3 block text-lg text-gray-900">
            {translate('between', { from: isolate(fromLabel), to: isolate(toLabel) })}
          </label>
          <TransportModeButtons
            cityIndex={cityIndex}
            isBusActive={isBusActive}
            isTrainActive={isTrainActive}
            onModeChange={onModeChange}
          />
          {transportMode?.mode && (
            <div>
              <label className="mb-2 block text-lg text-gray-700">
                {isTrainActive ? translate('trainDeparture') : translate('busDeparture')}
              </label>
              <input
                type="time"
                value={currentTime}
                onChange={(e) => onModeChange(cityIndex, transportMode.mode, e.target.value)}
                className="w-full rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
              />
            </div>
          )}
          {isTrainActive && (
            <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-4">
              <p className="mb-3 text-lg text-blue-900">{translate('trainGenerator')}</p>
              <div className="space-y-2 text-lg text-blue-800">
                <TrainGeneratorPreview
                  trainDepartureTime={transportMode?.trainDepartureTime || ''}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface CityTimelineEntryProps {
  city: TripCreationData['cities'][number];
  cityIndex: number;
  aantalSteden: number;
  nextCity: TripCreationData['cities'][number] | undefined;
  transportMode: TripCreationData['transportModes'][number];
  onTimeOverride: (
    cityIndex: number,
    field: 'check_in_time' | 'check_out_time',
    value: string,
  ) => void;
  onModeChange: (index: number, mode: 'bus' | 'train' | '', time?: string) => void;
  onEditStep: () => void;
}

function CityTimelineEntry(props: CityTimelineEntryProps) {
  const {
    city,
    cityIndex,
    aantalSteden,
    nextCity,
    transportMode,
    onTimeOverride,
    onModeChange,
    onEditStep,
  } = props;
  const translate = useTranslations('trips.create.timeline');
  const translateStays = useTranslations('trips.create.stays');
  const isLastCity = cityIndex === aantalSteden - 1;
  const checkOutDisabled = !city.check_out_time && !city.check_out_time_override && !isLastCity;
  const nightsLabel =
    city.nights > 0 ? translate('nights', { count: city.nights }) : translate('notFilledIn');

  return (
    <div className="space-y-6">
      <div className="relative flex items-start gap-6">
        <div className="relative z-10 flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-yellow-400 shadow-lg">
          <Hotel className="h-6 w-6 text-white" />
        </div>
        <div className="flex-1 pt-2">
          <div className="rounded-lg border-2 border-yellow-400 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-semibold text-gray-900">
                {translate('cityHeading', { number: cityIndex + 1 })}
                {city.city ? ` - ${city.city}` : ''}
              </h2>
              <button
                type="button"
                onClick={onEditStep}
                className="flex items-center gap-1 text-base text-yellow-600 hover:text-yellow-700"
              >
                <Edit2 className="h-5 w-5" />
                {translate('edit')}
              </button>
            </div>
            <div className="mt-4 mb-4 grid grid-cols-3 gap-4 rounded-lg border border-gray-200 bg-gray-50 p-4">
              <div>
                <label className="mb-1 block text-sm tracking-wide text-gray-500 uppercase">
                  {translateStays('city')}
                </label>
                <p className="text-lg text-gray-900">{city.city || translate('notSelected')}</p>
              </div>
              <div>
                <label className="mb-1 block text-sm tracking-wide text-gray-500 uppercase">
                  {translateStays('hotel')}
                </label>
                <p className="text-lg text-gray-900">
                  {city.hotel_name || translate('notSelected')}
                </p>
              </div>
              <div>
                <label className="mb-1 block text-sm tracking-wide text-gray-500 uppercase">
                  {translateStays('nights')}
                </label>
                <p className="text-lg text-gray-900">{nightsLabel}</p>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-4">
              <div>
                <label className="mb-2 block text-lg text-gray-700">{translate('checkIn')}</label>
                <div className="flex gap-2">
                  <input
                    type="date"
                    value={city.check_in_date}
                    readOnly
                    className="flex-1 rounded-lg border border-gray-300 bg-gray-50 px-3 py-3 text-lg text-gray-600"
                  />
                  <input
                    type="time"
                    value={city.check_in_time}
                    onChange={(e) => onTimeOverride(cityIndex, 'check_in_time', e.target.value)}
                    className="flex-1 rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
              </div>
              <div>
                <label className="mb-2 block text-lg text-gray-700">{translate('checkOut')}</label>
                <div className="flex gap-2">
                  <input
                    type="date"
                    value={city.check_out_date}
                    readOnly
                    className="flex-1 rounded-lg border border-gray-300 bg-gray-50 px-3 py-3 text-lg text-gray-600"
                  />
                  <input
                    type="time"
                    value={city.check_out_time}
                    onChange={(e) => onTimeOverride(cityIndex, 'check_out_time', e.target.value)}
                    disabled={checkOutDisabled}
                    title={
                      checkOutDisabled
                        ? translate('checkOutNeedsTransport')
                        : translate('adjustToOverride')
                    }
                    className="flex-1 rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400 disabled:cursor-not-allowed disabled:border-gray-200 disabled:bg-gray-100 disabled:text-gray-400"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      {!isLastCity && (
        <TransportConnectorCard
          cityIndex={cityIndex}
          city={city}
          nextCity={nextCity}
          transportMode={transportMode}
          onModeChange={onModeChange}
        />
      )}
    </div>
  );
}

// Small boolean helpers kept out of NieuweReisPage's own body so its
// complexity stays isolated from the render functions below it.
function isReferenceDataLoading(citiesPending: boolean, accommodationsPending: boolean): boolean {
  return citiesPending || accommodationsPending;
}

function isPageLoading(
  userPending: boolean,
  organizationId: string | undefined,
  guidesLoaded: boolean,
): boolean {
  return userPending || (!!organizationId && !guidesLoaded);
}

function isTripDraftDirty(formData: TripCreationData): boolean {
  return Boolean(formData.trip_name || formData.start_date || formData.end_date);
}

export default function NieuweReisPage() {
  const router = useRouter();
  const translate = useTranslations('trips.create');
  const translateRefusals = useTranslations('trips.refusals');
  const translateFlights = useTranslations('trips.create.flights');
  const translateStays = useTranslations('trips.create.stays');
  const isolate = useLeftToRight();
  const translateTimeline = useTranslations('trips.create.timeline');
  const { data: user, isPending: userPending } = useCurrentUser();
  const createTrip = useCreateTrip();
  const { data: cities = [], isPending: citiesPending } = useActiveCities();
  const { data: accommodations = [], isPending: accommodationsPending } = useActiveAccommodations();
  const referenceDataLoading = isReferenceDataLoading(citiesPending, accommodationsPending);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [guidesLoaded, setGuidesLoaded] = useState(false);
  const [currentStep, setCurrentStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const organizationId = user?.organization_id;
  const loading = isPageLoading(userPending, organizationId, guidesLoaded);

  const [formData, setFormData] = useState<TripCreationData>({
    trip_type: UMRAH_TRIP_TYPE,
    trip_name: '',
    start_date: '',
    end_date: '',
    lead_guide_id: '',
    city_count: 2,
    cities: [
      {
        city: '',
        hotel_name: '',
        check_in_date: '',
        check_out_date: '',
        check_in_time: '',
        check_out_time: '',
        nights: 0,
      },
      {
        city: '',
        hotel_name: '',
        check_in_date: '',
        check_out_date: '',
        check_in_time: '',
        check_out_time: '',
        nights: 0,
      },
    ],
    // Nu arrays met één initieel segment
    heenvlucht: [
      {
        flight_type: 'Direct',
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
      },
    ],
    terugvlucht: [
      {
        flight_type: 'Direct',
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
      },
    ],
    transport: [],
    transportModes: [{ mode: '' }, { mode: '' }],
    arrivalTransferTime: '',
    arrivalTransferOverride: false,
    departureTransferTime: '',
    departureTransferOverride: false,
  });

  useDashboardGuard();
  const sessionGuard = useSessionGuard({
    values: formData,
    restore: setFormData,
    isDirty: isTripDraftDirty(formData),
  });

  // Card #766: the Hadj section opens the wizard with Hadj preselected.
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get(TRIP_TYPE_PARAM);
    if (requestedTripType(requested) === HAJJ_TRIP_TYPE) {
      setFormData((previous) => ({ ...previous, trip_type: HAJJ_TRIP_TYPE }));
    }
  }, []);

  // Airport/airline reference data. A failed fetch degrades to an empty list:
  // the selects then only carry the placeholder plus the current value.
  const { data: airportList, isLoading: isLoadingAirports } = useActiveAirports();
  const { data: airlineList, isLoading: isLoadingAirlines } = useActiveAirlines();
  const airports: Airport[] = airportList ?? [];
  const airlines: Airline[] = airlineList ?? [];

  // Load guides for this organization. No matching query hook: useGuides
  // returns an enriched (per-guide group lookup) projection with a different
  // shape, so the wizard dropdown keeps the plain getByOrganizationId read.
  useEffect(() => {
    if (!organizationId) {
      return;
    }
    let active = true;
    guideService
      .getByOrganizationId(organizationId)
      .then((guidesData) => {
        if (active) {
          setGuides(guidesData);
        }
      })
      .finally(() => {
        if (active) {
          setGuidesLoaded(true);
        }
      });
    return () => {
      active = false;
    };
  }, [organizationId]);

  const handleInputChange = (field: string, value: unknown) => {
    setFormData((prev) => {
      const newData = {
        ...prev,
        [field]: value,
      };

      // Card #766: a Hajj trip has no upgrade hotels, so an earlier choice is dropped.
      if (field === 'trip_type' && value === HAJJ_TRIP_TYPE) {
        newData.cities = prev.cities.map((city) => ({ ...city, upgrade_hotel_name: undefined }));
      }

      // If city_count changes, adjust the cities array
      if (field === 'city_count') {
        const newAantalSteden = value as number;
        const currentCities = prev.cities;

        if (newAantalSteden > currentCities.length) {
          // Add new empty city objects
          const newCities = [...currentCities];
          for (let i = currentCities.length; i < newAantalSteden; i++) {
            newCities.push({
              city: '',
              hotel_name: '',
              check_in_date: '',
              check_out_date: '',
              check_in_time: '',
              check_out_time: '',
              nights: 0,
            });
          }
          newData.cities = newCities;

          // Also update transportModes array
          const newTransportModes = [...prev.transportModes];
          for (let i = prev.transportModes.length; i < newAantalSteden - 1; i++) {
            newTransportModes.push({ mode: '' });
          }
          newData.transportModes = newTransportModes;
        } else if (newAantalSteden < currentCities.length) {
          // Remove excess city objects
          newData.cities = currentCities.slice(0, newAantalSteden);
          newData.transportModes = prev.transportModes.slice(0, newAantalSteden - 1);
        }
      }

      return newData;
    });
  };

  const handleCityChange = (index: number, field: string, value: string | number) => {
    setFormData((prev) => ({
      ...prev,
      cities: prev.cities.map((city, i) => {
        if (i !== index) {
          return city;
        }
        // Changing the city invalidates the previously selected hotel.
        if (field === 'city') {
          return { ...city, city: value as string, hotel_name: '', upgrade_hotel_name: undefined };
        }
        const changed = { ...city, [field]: value };
        return field === 'hotel_name' && value === city.upgrade_hotel_name
          ? { ...changed, upgrade_hotel_name: '' }
          : changed;
      }),
    }));
  };

  const handleUpgradeHotelChange = (index: number, hotelName: string | undefined) => {
    setFormData((prev) => ({
      ...prev,
      cities: prev.cities.map((city, i) =>
        i === index ? { ...city, upgrade_hotel_name: hotelName } : city,
      ),
    }));
  };

  // Card #801: the upgrade hotel of a city, as the rows the shared section works with.
  const renderUpgradeHotel = (city: TripCreationData['cities'][number], index: number) => {
    if (!city.hotel_name || formData.trip_type === HAJJ_TRIP_TYPE) {
      return null;
    }
    const standard = { ...city, id: `city-${index}` };
    const upgrade =
      city.upgrade_hotel_name === undefined
        ? []
        : [
            {
              ...standard,
              id: `new-upgrade-${index}`,
              upgrade_of_id: standard.id,
              hotel_name: city.upgrade_hotel_name,
            },
          ];
    return (
      <StayUpgradeHotels<StayRow>
        standard={standard}
        rows={[standard, ...upgrade]}
        cities={cities}
        accommodations={accommodations}
        onChange={(rows) =>
          handleUpgradeHotelChange(index, rows.find((row) => row.upgrade_of_id)?.hotel_name)
        }
      />
    );
  };

  const handleTransportModeChange = (index: number, mode: 'bus' | 'train' | '', time?: string) => {
    setFormData((prev) => {
      // 1. Update de transport modus en tijd
      const newTransportModes = prev.transportModes.map((tm, i) =>
        i === index
          ? {
              ...tm,
              mode,
              ...(mode === 'bus' ? { busDepartureTime: time || '' } : {}),
              ...(mode === 'train' ? { trainDepartureTime: time || '' } : {}),
            }
          : tm,
      );

      // 2. CRUCIAAL: Reset de check-out override van de vertrekstad.
      // Als de gebruiker de transporttijd aanpast, moet de check-out tijd van het hotel
      // daarvoor weer automatisch berekend worden (override opheffen).
      const newCities = prev.cities.map((city, i) =>
        i === index
          ? { ...city, check_out_time_override: false } // Reset de blokkade zodat calculator zijn werk kan doen
          : city,
      );

      return {
        ...prev,
        transportModes: newTransportModes,
        cities: newCities,
      };
    });
  };

  const handleTimeOverride = (
    cityIndex: number,
    field: 'check_in_time' | 'check_out_time',
    value: string,
  ) => {
    setFormData((prev) => ({
      ...prev,
      cities: prev.cities.map((city, i) =>
        i === cityIndex
          ? {
              ...city,
              [field]: value,
              [`${field}_override`]: true,
            }
          : city,
      ),
    }));
  };

  const handleTransferOverride = (type: 'arrival' | 'departure', time: string) => {
    setFormData((prev) => {
      // Basis update voor de transfer tijd
      const updates: Partial<TripCreationData> = {
        [type === 'arrival' ? 'arrivalTransferTime' : 'departureTransferTime']: time,
        [type === 'arrival' ? 'arrivalTransferOverride' : 'departureTransferOverride']:
          time !== '' && time !== null,
      };

      // CRUCIAAL: Als we de 'arrival' transfer aanpassen, resetten we de override van Stad 1.
      // Hierdoor forceert de calculateLogistics (useEffect) direct hierna de nieuwe berekende tijd.
      if (type === 'arrival' && prev.cities.length > 0) {
        updates.cities = prev.cities.map((city, index) =>
          index === 0
            ? { ...city, check_in_time_override: false } // Reset de blokkade
            : city,
        );
      }

      // NIEUWE LOGICA: Voor vertrek (Laatste Hotel Check-out reset)
      else if (type === 'departure' && prev.cities.length > 0) {
        const lastCityIndex = prev.city_count - 1;
        updates.cities = prev.cities.map((city, index) =>
          index === lastCityIndex
            ? { ...city, check_out_time_override: false } // Reset de blokkade
            : city,
        );
      }

      return {
        ...prev,
        ...updates,
      };
    });
  };

  interface FlightChangeParams {
    type: 'heen' | 'terug';
    index: number;
    field: string;
    value: string;
  }

  const handleFlightChange = ({ type, index, field, value }: FlightChangeParams) => {
    const flightKey = type === 'heen' ? 'heenvlucht' : 'terugvlucht';
    setFormData((prev) => {
      const newFlights = prev[flightKey].map((flight, segmentIndex) =>
        segmentIndex === index ? { ...flight, [field]: value } : flight,
      );
      return { ...prev, [flightKey]: newFlights };
    });
  };

  const applyFlightSegmentPatch = (
    type: 'heen' | 'terug',
    index: number,
    patch: Partial<FlightSegmentData>,
  ) => {
    const flightKey = type === 'heen' ? 'heenvlucht' : 'terugvlucht';
    setFormData((prev) => {
      const newFlights = prev[flightKey].map((flight, segmentIndex) =>
        segmentIndex === index ? { ...flight, ...patch } : flight,
      );
      return { ...prev, [flightKey]: newFlights };
    });
  };

  interface AirportChangeParams {
    type: 'heen' | 'terug';
    index: number;
    field: 'departure_airport' | 'arrival_airport';
    airportId: string;
  }

  // The id is what gets saved; the label is mirrored into the legacy text
  // field because the step-5 preview and transport route names read it.
  const handleAirportChange = ({ type, index, field, airportId }: AirportChangeParams) => {
    const selected = airports.find((airport) => airport.id === airportId);
    const zoneEnd = field === 'departure_airport' ? 'departure' : 'arrival';
    applyFlightSegmentPatch(type, index, {
      [`${field}_id`]: airportId,
      [field]: selected ? airportLabel(selected) : '',
      ...zonePatchForAirport(zoneEnd, selected),
    });
  };

  const handleAirlineChange = (type: 'heen' | 'terug', index: number, airlineId: string) => {
    const selected = airlines.find((airline) => airline.id === airlineId);
    applyFlightSegmentPatch(type, index, {
      airline_id: airlineId,
      airline: selected?.name ?? '',
    });
  };

  const addFlightSegment = (type: 'heen' | 'terug') => {
    setFormData((prev) => {
      const flights = prev[type === 'heen' ? 'heenvlucht' : 'terugvlucht'];
      const lastFlight = flights[flights.length - 1];

      // Slimme default: departure_airport van nieuw segment = arrival_airport van vorige
      const newSegment: FlightSegmentData = {
        flight_type: '',
        flight_number: '',
        departure_airport_id: lastFlight?.arrival_airport_id || '',
        arrival_airport_id: '',
        airline_id: '',
        departure_airport: lastFlight?.arrival_airport || '',
        airline: '',
        departure_time: '',
        arrival_airport: '',
        arrival_time: '',
        flight_date: lastFlight?.flight_date || (type === 'heen' ? prev.start_date : prev.end_date),
      };

      return {
        ...prev,
        [type === 'heen' ? 'heenvlucht' : 'terugvlucht']: [...flights, newSegment],
      };
    });
  };

  const removeFlightSegment = (type: 'heen' | 'terug', index: number) => {
    setFormData((prev) => {
      const flights = prev[type === 'heen' ? 'heenvlucht' : 'terugvlucht'];

      // Zorg dat er altijd minimaal 1 segment overblijft
      if (flights.length <= 1) {
        return prev;
      }

      return {
        ...prev,
        [type === 'heen' ? 'heenvlucht' : 'terugvlucht']: flights.filter((_, i) => i !== index),
      };
    });
  };

  // Providers return free text. It is mapped onto reference ids by exact
  // (trimmed, case-insensitive) label match; an unmatched name leaves the id
  // empty for the user to pick, while the returned text is kept for display.
  const applyFetchedFlightData = (type: 'heen' | 'terug', index: number, data: FlightData) => {
    const departureAirportId = matchAirportIdByLabel(airports, data.departure_airport);
    const arrivalAirportId = matchAirportIdByLabel(airports, data.arrival_airport);
    applyFlightSegmentPatch(type, index, {
      airline_id: matchAirlineIdByName(airlines, data.airline),
      departure_airport_id: departureAirportId,
      arrival_airport_id: arrivalAirportId,
      ...zonePatchFromLookup({
        lookup: data,
        departureAirport: airports.find((airport) => airport.id === departureAirportId),
        arrivalAirport: airports.find((airport) => airport.id === arrivalAirportId),
      }),
      airline: data.airline || '',
      departure_airport: data.departure_airport || '',
      arrival_airport: data.arrival_airport || '',
      departure_time: data.departure_time || '',
      arrival_time: data.arrival_time || '',
      flight_type: data.flight_type === 'direct' ? 'Direct' : 'Met overstap',
    });
  };

  interface FlightFetchRequest {
    type: 'heen' | 'terug';
    index: number;
    flightNumber: string;
    actualDate: string;
  }

  const fetchAndApplyFlightApiData = async (request: FlightFetchRequest) => {
    const { type, index, flightNumber, actualDate } = request;
    try {
      const result = await lookupFlightAction({
        flightNumber,
        date: actualDate,
        direction: type,
      });
      if (!result.ok || !result.data) {
        alert(result.error ?? translateFlights('lookupUnknownError'));
        return;
      }
      applyFetchedFlightData(type, index, result.data);
    } catch {
      alert(translateFlights('lookupFailed'));
    }
  };

  const fetchFlightData = async (type: 'heen' | 'terug', index: number) => {
    const flightKey = type === 'heen' ? 'heenvlucht' : 'terugvlucht';
    const flightData = formData[flightKey][index];

    if (!flightData) {
      alert(translateFlights('segmentNotFound'));
      return;
    }

    const fallbackDate = defaultFlightDate(formData, type);
    const actualDate = convertDateToYYYYMMDD(flightData.flight_date || fallbackDate);

    if (!flightData.flight_number || !actualDate) {
      alert(translateFlights('needNumberAndDate'));
      return;
    }

    await fetchAndApplyFlightApiData({
      type,
      index,
      flightNumber: flightData.flight_number,
      actualDate,
    });
  };

  // Main logistics calculator. Reads everything from the prev state inside
  // setFormData so the callback has no closure over formData; this keeps its
  // reference stable and prevents an infinite render loop with the effect
  // below that depends on calculateLogistics.
  const calculateLogistics = useCallback(() => {
    setFormData((prev) => {
      if (!prev.heenvlucht || prev.heenvlucht.length === 0) {
        return prev;
      }
      if (!prev.terugvlucht || prev.terugvlucht.length === 0) {
        return prev;
      }
      if (!prev.start_date) {
        return prev;
      }

      const lastHeenvlucht = prev.heenvlucht[prev.heenvlucht.length - 1];
      if (!lastHeenvlucht?.arrival_time) {
        return prev;
      }

      const firstTerugvlucht = prev.terugvlucht[0];
      if (!firstTerugvlucht?.departure_time) {
        return prev;
      }

      return applyLogisticsToFormData(prev);
    });
  }, []);

  // Auto-calculate logistics when relevant data changes (only in Step 5)
  const heenvluchtLength = formData.heenvlucht.length;
  const terugvluchtLength = formData.terugvlucht.length;
  const cityNightsKey = formData.cities.map((city) => city.nights).join(',');
  const lastHeenvluchtArrivalTime = getLastFlightSegmentValue(formData.heenvlucht, 'arrival_time');
  const lastHeenvluchtArrivalAirport = getLastFlightSegmentValue(
    formData.heenvlucht,
    'arrival_airport',
  );
  const firstTerugvluchtDepartureTime = getFirstFlightSegmentValue(
    formData.terugvlucht,
    'departure_time',
  );
  const firstTerugvluchtDepartureAirport = getFirstFlightSegmentValue(
    formData.terugvlucht,
    'departure_airport',
  );

  useEffect(() => {
    const hasValidFlightData =
      currentStep === 5 &&
      heenvluchtLength > 0 &&
      lastHeenvluchtArrivalTime &&
      terugvluchtLength > 0 &&
      firstTerugvluchtDepartureTime &&
      formData.start_date;

    if (hasValidFlightData) {
      calculateLogistics();
    }
  }, [
    lastHeenvluchtArrivalTime,
    lastHeenvluchtArrivalAirport,
    heenvluchtLength,
    firstTerugvluchtDepartureTime,
    firstTerugvluchtDepartureAirport,
    terugvluchtLength,
    formData.start_date,
    formData.end_date,
    formData.city_count,
    formData.transportModes,
    cityNightsKey,
    formData.arrivalTransferTime,
    formData.arrivalTransferOverride,
    formData.departureTransferTime,
    formData.departureTransferOverride,
    currentStep,
    calculateLogistics,
  ]);

  const nextStep = () => {
    const wizardError = findWizardError(currentStep, formData, {
      create: translate,
      refusals: translateRefusals,
    });
    if (wizardError) {
      setError(wizardError);
      return;
    }
    setError(null);
    if (currentStep < 5) {
      // Changed to 5 steps
      const newStep = currentStep + 1;
      setCurrentStep(newStep);

      // Trigger logistics calculation when entering step 5
      if (newStep === 5) {
        setTimeout(() => {
          calculateLogistics();
        }, 100); // Small delay to ensure state is updated
      }
    }
  };

  const prevStep = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const createAllFlights = async (tripId: string) => {
    for (let legIndex = 0; legIndex < formData.heenvlucht.length; legIndex++) {
      const segment = formData.heenvlucht[legIndex];
      if (isFlightSegmentEmpty(segment)) {
        continue;
      }
      await tripService.createFlight(
        tripId,
        buildFlightPayload(segment, {
          direction: 'heen',
          legIndex,
          fallbackDate: defaultFlightDate(formData, 'heen'),
        }),
      );
    }
    for (let legIndex = 0; legIndex < formData.terugvlucht.length; legIndex++) {
      const segment = formData.terugvlucht[legIndex];
      if (isFlightSegmentEmpty(segment)) {
        continue;
      }
      await tripService.createFlight(
        tripId,
        buildFlightPayload(segment, {
          direction: 'terug',
          legIndex,
          fallbackDate: defaultFlightDate(formData, 'terug'),
        }),
      );
    }
  };

  const createAllAccommodations = async (tripId: string) => {
    for (const city of formData.cities) {
      if (!city.city || !city.hotel_name) {
        continue;
      }
      const stay = await tripService.createAccommodation(tripId, {
        city: city.city,
        hotel_name: city.hotel_name,
        check_in_date: city.check_in_date,
        check_out_date: city.check_out_date,
        check_in_time: city.check_in_time,
        check_out_time: city.check_out_time,
        // Card #787: a hotel picked from the list is linked to the hotel master data.
        ...accommodationLinkPayload({
          accommodations,
          cities,
          current: { city: city.city, hotel_name: city.hotel_name },
        }),
      });
      if (city.upgrade_hotel_name) {
        await tripService.createUpgradeHotel(tripId, {
          upgrade_of_id: stay.id,
          hotel_name: city.upgrade_hotel_name,
          ...accommodationLinkPayload({
            accommodations,
            cities,
            current: { city: city.city, hotel_name: city.upgrade_hotel_name },
          }),
        });
      }
    }
  };

  const createAllTransport = async (tripId: string) => {
    for (const transport of formData.transport) {
      if (!transport.transport_type) {
        continue;
      }
      await tripService.createTransport(tripId, {
        route_name: transport.route_name,
        transport_type: transport.transport_type,
        transport_date: transport.transport_date,
        transport_time: transport.transport_time,
      });
    }
  };

  const buildTripPayload = (leadGuideName: string | null): TripFormData => ({
    type: formData.trip_type,
    trip_name: formData.trip_name,
    trip_code: generateTripCode(),
    day_count: calculateTripDays(formData.start_date, formData.end_date),
    status: 'planned',
    start_date: formData.start_date,
    end_date: formData.end_date ?? undefined,
    lead_guide_id: toLeadGuideId(formData.lead_guide_id),
    guides_info: leadGuideName ?? undefined,
    city_count: formData.city_count,
    groups_count: 0,
    pilgrim_count: 0,
  });

  const isTripDataComplete = (): boolean => {
    const wizardError = findWizardError(5, formData, {
      create: translate,
      refusals: translateRefusals,
    });
    if (wizardError) {
      setError(wizardError);
      return false;
    }
    return true;
  };

  const resolveLeadGuideName = (): string | null => {
    const selectedGuide = guides.find((guide) => guide.id === formData.lead_guide_id);
    if (!selectedGuide) {
      return null;
    }
    return `${selectedGuide.first_name} ${selectedGuide.last_name}`;
  };

  const handleSubmit = async () => {
    if (!user?.organization_id) {
      return;
    }
    if (!isTripDataComplete()) {
      return;
    }
    if (!(await sessionGuard.ensureSession())) {
      return;
    }

    try {
      setSaving(true);
      setError(null);

      const leadGuideName = resolveLeadGuideName();

      const newTrip = await createTrip.mutateAsync({
        organizationId: user.organization_id,
        formData: buildTripPayload(leadGuideName),
      });

      await createAllFlights(newTrip.id);
      await createAllAccommodations(newTrip.id);
      await createAllTransport(newTrip.id);

      router.push(`/dashboard/organisator/reizen/${newTrip.id}`);
    } catch (err: unknown) {
      if (isUnauthorizedFailure(err)) {
        sessionGuard.handleSessionExpired();
        return;
      }
      const message = err instanceof Error ? err.message : '';
      setError(resolveSubmitError(message, translateRefusals));
    } finally {
      setSaving(false);
    }
  };

  // --- Step render functions (complexity isolated from NieuweReisPage) ---

  function renderNavigationButtons() {
    return (
      <div className="mt-8 flex justify-between">
        <div>
          {currentStep > 1 && (
            <button
              onClick={prevStep}
              className="rounded-lg border border-gray-300 px-6 py-3 text-lg text-gray-700 transition-colors hover:bg-gray-50"
            >
              {translate('nav.previous')}
            </button>
          )}
        </div>
        <div className="flex space-x-4">
          <button
            onClick={() => router.push('/dashboard/organisator/reizen')}
            className="rounded-lg border border-gray-300 px-6 py-3 text-lg text-gray-700 transition-colors hover:bg-gray-50"
          >
            {translate('nav.cancel')}
          </button>
          {currentStep < 5 ? (
            <button
              onClick={nextStep}
              className="rounded-lg bg-yellow-400 px-6 py-3 text-lg text-gray-800 transition-colors hover:bg-yellow-500"
            >
              {translate('nav.next')}
            </button>
          ) : (
            <button
              onClick={handleSubmit}
              disabled={saving}
              className="rounded-lg bg-yellow-400 px-6 py-3 text-lg text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
            >
              {saving ? translate('nav.creating') : translate('nav.create')}
            </button>
          )}
        </div>
      </div>
    );
  }

  function renderStepContent() {
    if (currentStep === 1) {
      return renderStep1();
    }
    if (currentStep === 2) {
      return renderStep2();
    }
    if (currentStep === 3) {
      return renderStep3();
    }
    if (currentStep === 4) {
      return renderStep4();
    }
    if (currentStep === 5) {
      return renderStep5();
    }
    return null;
  }

  function renderStep1() {
    return (
      <div className="space-y-6">
        <div>
          <label className="mb-2 block text-lg text-gray-700">{translate('step1.tripName')}</label>
          <input
            type="text"
            value={formData.trip_name}
            onChange={(e) => handleInputChange('trip_name', e.target.value)}
            className="w-full border-b-2 border-yellow-400 px-3 py-3 text-lg focus:border-yellow-500 focus:outline-none"
            placeholder={translate('step1.tripNamePlaceholder')}
          />
        </div>
        <TripTypeField
          value={formData.trip_type}
          onChange={(type) => handleInputChange('trip_type', type)}
        />
        <div className="grid grid-cols-2 gap-6">
          <div>
            <label className="mb-2 block text-lg text-gray-700">
              {translate('step1.startDate')}
            </label>
            <input
              type="date"
              value={formData.start_date}
              onChange={(e) => handleInputChange('start_date', e.target.value)}
              className="w-full border-b-2 border-yellow-400 px-3 py-3 text-lg focus:border-yellow-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-2 block text-lg text-gray-700">{translate('step1.endDate')}</label>
            <input
              type="date"
              value={formData.end_date}
              min={todayInTimeZone()}
              onChange={(e) => handleInputChange('end_date', e.target.value)}
              className="w-full border-b-2 border-yellow-400 px-3 py-3 text-lg focus:border-yellow-500 focus:outline-none"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-6">
          <div>
            <label htmlFor="lead_guide_id" className="mb-2 block text-lg text-gray-700">
              {translate('step1.guide')}{' '}
              <span className="text-sm font-normal text-gray-500">
                {translate('step1.optional')}
              </span>
            </label>
            <select
              id="lead_guide_id"
              aria-describedby="lead_guide_help"
              value={formData.lead_guide_id}
              onChange={(e) => handleInputChange('lead_guide_id', e.target.value)}
              className="w-full rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
            >
              <option value="">{translate('step1.selectGuide')}</option>
              {guides.map((guide) => (
                <option key={guide.id} value={guide.id} data-ph-mask>
                  {guide.first_name} {guide.last_name}
                </option>
              ))}
            </select>
            <p id="lead_guide_help" className="mt-1 text-sm text-gray-500">
              {translate('step1.guideHelp')}
            </p>
          </div>
          <div>
            <label className="mb-2 block text-lg text-gray-700">
              {translate('step1.cityCount')}
            </label>
            <select
              value={formData.city_count || 2}
              onChange={(e) => handleInputChange('city_count', parseInt(e.target.value))}
              className="w-full rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
            >
              <option value={1}>1</option>
              <option value={2}>2</option>
              <option value={3}>3</option>
              <option value={4}>4</option>
              <option value={5}>5</option>
            </select>
          </div>
        </div>
      </div>
    );
  }

  function renderStep2() {
    const lastHeenvlucht = formData.heenvlucht[formData.heenvlucht.length - 1];
    const showAddHeenvlucht =
      formData.heenvlucht.length > 0 && lastHeenvlucht?.flight_type === 'Met overstap';
    return (
      <div className="space-y-6">
        {formData.heenvlucht.map((segment, index) =>
          renderFlightSegmentForm(segment, index, 'heen'),
        )}
        {showAddHeenvlucht && (
          <button
            type="button"
            onClick={() => addFlightSegment('heen')}
            className="w-full rounded-lg bg-yellow-400 px-4 py-3 text-lg font-medium text-white transition-colors hover:bg-yellow-500"
          >
            {translateFlights('addFlight')}
          </button>
        )}
      </div>
    );
  }

  function renderStep3() {
    const lastTerugvlucht = formData.terugvlucht[formData.terugvlucht.length - 1];
    const showAddTerugvlucht =
      formData.terugvlucht.length > 0 && lastTerugvlucht?.flight_type === 'Met overstap';
    return (
      <div className="space-y-6">
        {formData.terugvlucht.map((segment, index) =>
          renderFlightSegmentForm(segment, index, 'terug'),
        )}
        {showAddTerugvlucht && (
          <button
            type="button"
            onClick={() => addFlightSegment('terug')}
            className="w-full rounded-lg bg-yellow-400 px-4 py-3 text-lg font-medium text-white transition-colors hover:bg-yellow-500"
          >
            {translateFlights('addFlight')}
          </button>
        )}
      </div>
    );
  }

  interface FlightZoneFieldsInput {
    segment: FlightSegmentData;
    type: 'heen' | 'terug';
    index: number;
    date: string;
  }

  // Zone of each end of the segment: the airport's own zone, or a select when
  // the airport has none. Shown once an airport is picked for that end.
  function renderFlightZoneFields({ segment, type, index, date }: FlightZoneFieldsInput) {
    const renderEnd = (end: 'departure' | 'arrival') => {
      const airportId = segment[`${end}_airport_id`];
      if (!airportId && !segment[`${end}_airport`]) {
        return <div />;
      }
      return (
        <FlightZoneField
          end={end}
          airportZone={airports.find((airport) => airport.id === airportId)?.time_zone}
          value={segment[`${end}_time_zone`] ?? ''}
          date={date}
          onChange={(zone) =>
            handleFlightChange({ type, index, field: `${end}_time_zone`, value: zone })
          }
        />
      );
    };
    return (
      <div className="mb-4 grid grid-cols-2 gap-6">
        {renderEnd('departure')}
        {renderEnd('arrival')}
      </div>
    );
  }

  function renderFlightSegmentForm(
    segment: FlightSegmentData,
    index: number,
    type: 'heen' | 'terug',
  ) {
    const flightList = type === 'heen' ? formData.heenvlucht : formData.terugvlucht;
    const defaultDate = defaultFlightDate(formData, type);
    const singleFlightLabel =
      type === 'heen' ? translateFlights('outbound') : translateFlights('return');
    const labelTitle =
      flightList.length > 1
        ? translateFlights('flightN', { number: index + 1 })
        : singleFlightLabel;
    const airportPlaceholder = isLoadingAirports
      ? translateFlights('loading')
      : translateFlights('selectAirport');
    const airlinePlaceholder = isLoadingAirlines
      ? translateFlights('loading')
      : translateFlights('selectAirline');
    const departureAirportChoices = withPlaceholderOption(
      airportOptions(airports, {
        id: segment.departure_airport_id,
        label: segment.departure_airport,
      }),
      airportPlaceholder,
    );
    const arrivalAirportChoices = withPlaceholderOption(
      airportOptions(airports, {
        id: segment.arrival_airport_id,
        label: segment.arrival_airport,
      }),
      airportPlaceholder,
    );
    const airlineChoices = withPlaceholderOption(
      airlineOptions(airlines, { id: segment.airline_id, label: segment.airline }),
      airlinePlaceholder,
    );
    return (
      <div key={index} className="mb-4 rounded-lg border border-gray-200 p-4">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-xl font-semibold text-gray-900">{labelTitle}</h3>
          {flightList.length > 1 && (
            <button
              type="button"
              onClick={() => removeFlightSegment(type, index)}
              className="rounded-lg border border-red-300 px-3 py-2 text-sm text-red-600 transition-colors hover:bg-red-50"
            >
              {translateFlights('remove')}
            </button>
          )}
        </div>
        <div className="mb-4 grid grid-cols-3 gap-6">
          <div>
            <label className="mb-2 block text-lg text-gray-700">
              {translateFlights('flightNumber')}
            </label>
            <input
              type="text"
              value={segment.flight_number}
              onChange={(e) =>
                handleFlightChange({ type, index, field: 'flight_number', value: e.target.value })
              }
              className="w-full border-b-2 border-yellow-400 px-3 py-3 text-lg focus:border-yellow-500 focus:outline-none"
              placeholder={translateFlights('flightNumber')}
              dir="ltr"
            />
          </div>
          <div>
            <label className="mb-2 block text-lg text-gray-700">{translateFlights('date')}</label>
            <input
              type="date"
              value={segment.flight_date || defaultDate}
              onChange={(e) =>
                handleFlightChange({ type, index, field: 'flight_date', value: e.target.value })
              }
              className="w-full border-b-2 border-yellow-400 px-3 py-3 text-lg focus:border-yellow-500 focus:outline-none"
            />
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={() => fetchFlightData(type, index)}
              className="rounded-lg border-2 border-yellow-400 bg-white px-4 py-3 text-lg text-yellow-400 transition-colors hover:bg-yellow-50"
            >
              {translateFlights('lookup')}
            </button>
          </div>
        </div>
        <div className="mb-4 grid grid-cols-2 gap-6">
          <div>
            <label className="mb-2 block text-lg text-gray-700">
              {translateFlights('flightType')}
            </label>
            <select
              value={segment.flight_type}
              onChange={(e) =>
                handleFlightChange({ type, index, field: 'flight_type', value: e.target.value })
              }
              className="w-full rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
            >
              <option value="">{translateFlights('selectFlightType')}</option>
              <option value="Direct">{translateFlights('types.Direct')}</option>
              <option value="Met overstap">{translateFlights('types.withStopover')}</option>
            </select>
          </div>
        </div>
        <div className="mb-4 grid grid-cols-2 gap-6">
          <div>
            <label className="mb-2 block text-lg text-gray-700">
              {translateFlights('departureAirport')}
            </label>
            <select
              value={segment.departure_airport_id}
              disabled={isLoadingAirports}
              onChange={(e) =>
                handleAirportChange({
                  type,
                  index,
                  field: 'departure_airport',
                  airportId: e.target.value,
                })
              }
              className="w-full rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
            >
              {departureAirportChoices.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-2 block text-lg text-gray-700">
              {translateFlights('arrivalAirport')}
            </label>
            <select
              value={segment.arrival_airport_id}
              disabled={isLoadingAirports}
              onChange={(e) =>
                handleAirportChange({
                  type,
                  index,
                  field: 'arrival_airport',
                  airportId: e.target.value,
                })
              }
              className="w-full rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
            >
              {arrivalAirportChoices.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        {renderFlightZoneFields({ segment, type, index, date: segment.flight_date || defaultDate })}
        <div className="mb-4 grid grid-cols-2 gap-6">
          <div>
            <label className="mb-2 block text-lg text-gray-700">
              {translateFlights('departureTime')}
            </label>
            <input
              type="time"
              value={segment.departure_time}
              onChange={(e) =>
                handleFlightChange({ type, index, field: 'departure_time', value: e.target.value })
              }
              className="w-full border-b-2 border-yellow-400 px-3 py-3 text-lg focus:border-yellow-500 focus:outline-none"
              placeholder={translateFlights('timePlaceholder')}
            />
          </div>
          <div>
            <label className="mb-2 block text-lg text-gray-700">
              {translateFlights('arrivalTime')}
            </label>
            <input
              type="time"
              value={segment.arrival_time}
              onChange={(e) =>
                handleFlightChange({ type, index, field: 'arrival_time', value: e.target.value })
              }
              className="w-full border-b-2 border-yellow-400 px-3 py-3 text-lg focus:border-yellow-500 focus:outline-none"
              placeholder={translateFlights('timePlaceholder')}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-6">
          <div>
            <label className="mb-2 block text-lg text-gray-700">
              {translateFlights('airline')}
            </label>
            <select
              value={segment.airline_id}
              disabled={isLoadingAirlines}
              onChange={(e) => handleAirlineChange(type, index, e.target.value)}
              className="w-full rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
            >
              {airlineChoices.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    );
  }

  function renderHeenvluchtTimelineCard() {
    const lastHeenvlucht = formData.heenvlucht[formData.heenvlucht.length - 1];
    return (
      <div className="relative flex items-start gap-6">
        <div className="relative z-10 flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-yellow-400 shadow-lg">
          <Plane className="h-6 w-6 text-white" />
        </div>
        <div className="flex-1 pt-2">
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
            <div className="mb-3">
              <h3 className="mb-2 text-lg font-semibold text-gray-900">
                {translateTimeline('outboundHeading')}
              </h3>
              <div className="mb-2 flex items-center gap-2">
                <MapPin className="h-5 w-5 text-gray-500" />
                <span className="text-lg text-gray-900">
                  {generateRouteString(formData.heenvlucht)}
                </span>
              </div>
              {formData.heenvlucht.length > 1 && (
                <div className="mb-2 text-base text-gray-600">
                  {generateFlightDetails(formData.heenvlucht)}
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="flex items-center gap-2 text-lg text-gray-700">
                <Clock className="h-5 w-5" />
                <span>
                  {translateTimeline('departureLine', {
                    time: formatTime(formData.heenvlucht[0]?.departure_time || ''),
                  })}
                </span>
              </div>
              <div className="flex items-center gap-2 text-lg text-gray-700">
                <Clock className="h-5 w-5" />
                <span>
                  {translateTimeline('arrivalLine', {
                    time: formatTime(lastHeenvlucht?.arrival_time || ''),
                  })}
                </span>
              </div>
            </div>
            <div className="mt-2 text-base text-gray-600">
              <span className="font-medium">{translateTimeline('arrivalAirportLabel')}</span>{' '}
              {lastHeenvlucht?.arrival_airport || ''}
            </div>
          </div>
        </div>
      </div>
    );
  }

  function renderArrivalTransferCard() {
    return (
      <div className="relative flex items-start gap-6">
        <div className="relative z-10 flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-gray-200">
          <Bus className="h-6 w-6 text-gray-600" />
        </div>
        <div className="flex-1 pt-2">
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
            <label className="mb-3 block text-lg text-gray-900">
              {translateTimeline('transportTo', {
                place: formData.cities[0]?.hotel_name || translateTimeline('hotelFallback'),
              })}
            </label>
            <div className="mb-4 flex gap-4">
              <div className="flex flex-1 items-center justify-center rounded-lg border-2 border-yellow-400 bg-yellow-50 px-4 py-3 text-lg text-yellow-700">
                <Bus className="me-2 h-6 w-6" />
                {translateTimeline('busTransfer')}
              </div>
              <div className="flex-1"></div>
            </div>
            <div>
              <label className="mb-2 block text-lg text-gray-700">
                {translateTimeline('arrivalDeparture')}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="time"
                  value={formData.arrivalTransferTime}
                  onChange={(e) => handleTransferOverride('arrival', e.target.value)}
                  className="flex-1 rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                />
                {formData.arrivalTransferOverride && (
                  <button
                    type="button"
                    onClick={() => handleTransferOverride('arrival', '')}
                    className="rounded-lg border border-yellow-400 px-3 py-3 text-gray-400 transition-colors hover:bg-yellow-50 hover:text-gray-600"
                    title={translateTimeline('resetArrival')}
                  >
                    <Edit2 className="h-5 w-5" />
                  </button>
                )}
              </div>
              <p className="mt-2 text-base text-gray-500">
                {formData.arrivalTransferOverride
                  ? translateTimeline('manual')
                  : translateTimeline('autoArrival')}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  function renderDepartureTransferCard() {
    const lastCityHotelName = formData.cities[formData.city_count - 1]?.hotel_name;
    return (
      <div className="relative flex items-start gap-6">
        <div className="relative z-10 flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-gray-200">
          <Bus className="h-6 w-6 text-gray-600" />
        </div>
        <div className="flex-1 pt-2">
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
            <label className="mb-3 block text-lg text-gray-900">
              {translateTimeline('transportToAirport', {
                airport:
                  formData.terugvlucht[0]?.departure_airport ||
                  translateTimeline('airportFallback'),
                from: lastCityHotelName
                  ? translateTimeline('fromHotel', { hotel: isolate(lastCityHotelName) })
                  : '',
              })}
            </label>
            <div className="mb-4 flex gap-4">
              <div className="flex flex-1 items-center justify-center rounded-lg border-2 border-yellow-400 bg-yellow-50 px-4 py-3 text-lg text-yellow-700">
                <Bus className="me-2 h-6 w-6" />
                {translateTimeline('busTransfer')}
              </div>
              <div className="flex-1"></div>
            </div>
            <div>
              <label className="mb-2 block text-lg text-gray-700">
                {translateTimeline('beforeFlightDeparture')}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="time"
                  value={formData.departureTransferTime}
                  onChange={(e) => handleTransferOverride('departure', e.target.value)}
                  className="flex-1 rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                />
                {formData.departureTransferOverride && (
                  <button
                    type="button"
                    onClick={() => handleTransferOverride('departure', '')}
                    className="rounded-lg border border-yellow-400 px-3 py-3 text-gray-400 transition-colors hover:bg-yellow-50 hover:text-gray-600"
                    title={translateTimeline('resetDeparture')}
                  >
                    <Edit2 className="h-5 w-5" />
                  </button>
                )}
              </div>
              <p className="mt-2 text-base text-gray-500">
                {formData.departureTransferOverride
                  ? translateTimeline('manual')
                  : translateTimeline('autoDeparture')}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  function renderTerugvluchtTimelineCard() {
    return (
      <div className="relative flex items-start gap-6">
        <div className="relative z-10 flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-yellow-400 shadow-lg">
          <Plane className="h-6 w-6 rotate-180 text-white" />
        </div>
        <div className="flex-1 pt-2">
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
            <div className="mb-3">
              <h3 className="mb-2 text-lg font-semibold text-gray-900">
                {translateTimeline('returnHeading')}
              </h3>
              <div className="mb-2 flex items-center gap-2">
                <MapPin className="h-5 w-5 text-gray-500" />
                <span className="text-lg text-gray-900">
                  {generateRouteString(formData.terugvlucht)}
                </span>
              </div>
              {formData.terugvlucht.length > 1 && (
                <div className="mb-2 text-base text-gray-600">
                  {generateFlightDetails(formData.terugvlucht)}
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="flex items-center gap-2 text-lg text-gray-700">
                <Clock className="h-5 w-5" />
                <span>
                  {translateTimeline('departureLine', {
                    time: formatTime(formData.terugvlucht[0]?.departure_time || ''),
                  })}
                </span>
              </div>
              <div className="flex items-center gap-2 text-lg text-gray-700">
                <Clock className="h-5 w-5" />
                <span>
                  {translateTimeline('arrivalLine', {
                    time: formatTime(
                      formData.terugvlucht[formData.terugvlucht.length - 1]?.arrival_time || '',
                    ),
                  })}
                </span>
              </div>
            </div>
            <div className="mt-2 text-base text-gray-600">
              <span className="font-medium">{translateTimeline('departureAirportLabel')}</span>{' '}
              {formData.terugvlucht[0]?.departure_airport || ''}
            </div>
          </div>
        </div>
      </div>
    );
  }

  function renderStep5() {
    const hasHeenvluchtArrival =
      formData.heenvlucht.length > 0 &&
      formData.heenvlucht[formData.heenvlucht.length - 1]?.arrival_time;
    const hasTerugvluchtDeparture =
      formData.terugvlucht.length > 0 && formData.terugvlucht[0]?.departure_time;
    return (
      <div className="space-y-6">
        <div className="relative">
          <div className="absolute top-0 bottom-0 left-8 w-0.5 bg-yellow-400"></div>
          <div className="space-y-8">
            {hasHeenvluchtArrival && renderHeenvluchtTimelineCard()}
            {hasHeenvluchtArrival && renderArrivalTransferCard()}
            {formData.cities.slice(0, formData.city_count).map((city, index) => (
              <CityTimelineEntry
                key={index}
                city={city}
                cityIndex={index}
                aantalSteden={formData.city_count}
                nextCity={formData.cities[index + 1]}
                transportMode={formData.transportModes[index]}
                onTimeOverride={handleTimeOverride}
                onModeChange={handleTransportModeChange}
                onEditStep={() => setCurrentStep(4)}
              />
            ))}
            {hasTerugvluchtDeparture && formData.cities.length > 0 && renderDepartureTransferCard()}
            {hasTerugvluchtDeparture && renderTerugvluchtTimelineCard()}
          </div>
        </div>
      </div>
    );
  }

  function renderStep4() {
    return (
      <div className="space-y-8">
        <p className="mb-6 text-base text-gray-600">{translateStays('intro')}</p>
        {formData.cities.slice(0, formData.city_count).map((city, index) => {
          const cityHotelOptions = hotelOptions({
            accommodations,
            cities,
            cityName: city.city,
            currentHotelName: city.hotel_name,
          });
          const showNoHotelsMessage =
            !referenceDataLoading && !!city.city && cityHotelOptions.length === 0;

          return (
            <div key={index} className="rounded-lg border border-gray-200 bg-white p-6">
              <SectionTitle title={translateStays('stayCity', { number: index + 1 })} />
              <div className="mt-4 grid grid-cols-3 gap-6">
                <div>
                  <label className="mb-2 block text-lg text-gray-700">
                    {translateStays('city')}
                  </label>
                  <select
                    value={city.city}
                    onChange={(e) => handleCityChange(index, 'city', e.target.value)}
                    className="w-full rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                    disabled={referenceDataLoading}
                  >
                    <option value="">
                      {referenceDataLoading
                        ? translateFlights('loading')
                        : translateStays('selectCity')}
                    </option>
                    {cityOptions(cities, city.city).map((cityOption) => (
                      <option key={cityOption.value} value={cityOption.value}>
                        {cityOption.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-2 block text-lg text-gray-700">
                    {translateStays('hotel')}
                  </label>
                  <select
                    value={city.hotel_name}
                    onChange={(e) => handleCityChange(index, 'hotel_name', e.target.value)}
                    className="w-full rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                    disabled={!city.city || referenceDataLoading}
                  >
                    <option value="">
                      {referenceDataLoading
                        ? translateFlights('loading')
                        : translateStays('selectHotel')}
                    </option>
                    {cityHotelOptions.map((hotel) => (
                      <option key={hotel.value} value={hotel.value}>
                        {hotel.label}
                      </option>
                    ))}
                  </select>
                  {showNoHotelsMessage && (
                    <p className="mt-2 text-sm text-gray-500">
                      {translateStays('noHotels', { city: isolate(city.city) })}
                    </p>
                  )}
                </div>
                <div>
                  <label className="mb-2 block text-lg text-gray-700">
                    {translateStays('nights')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={city.nights || ''}
                    onChange={(e) =>
                      handleCityChange(
                        index,
                        'nights',
                        e.target.value === '' ? 0 : parseInt(e.target.value) || 0,
                      )
                    }
                    className="w-full rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                    placeholder={translateStays('nights')}
                  />
                </div>
              </div>
              {renderUpgradeHotel(city, index)}
            </div>
          );
        })}
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader currentPage="reizen" />
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="animate-pulse">
            <div className="mb-6 h-8 w-1/4 rounded bg-gray-200"></div>
            <div className="rounded-lg bg-white p-8 shadow">
              <div className="h-64 rounded bg-gray-200"></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="reizen" />

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Page Header */}
        <div className="mb-8">
          <PageTitle
            title={translate('title')}
            subtitle={translate('subtitle', {
              step: currentStep,
              stepName: translate(`steps.${currentStep}`),
            })}
          />
        </div>

        {/* Form Card */}
        <div className="rounded-lg bg-white p-8 shadow">
          {error && (
            <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4">
              <p className="text-red-800">{error}</p>
            </div>
          )}

          {renderStepContent()}

          {/* Navigation Buttons */}
          {renderNavigationButtons()}
        </div>
      </div>
    </div>
  );
}
