// Card #853: the times the trip wizard fills in, as the organization set them in `trip_settings`.

import { DEFAULT_FIRST_NIGHT_CUTOFF, firstNightCutoff } from './hotel-night';

import type { TripSettings } from '@/lib/types';

/** Who decides how many rooms a trip has: the bookings, or the organizer beforehand. */
export type RoomCountMode = 'from_bookings' | 'fixed';

export interface TripScheduleSettings {
  arrivalTransferAfterLandingMinutes: number;
  checkInAfterTransferMinutes: number;
  checkOutBeforeDepartureMinutes: number;
  /** HH:MM */
  intercityDepartureTime: string;
  busToCheckInMinutes: number;
  trainStationTransferBeforeMinutes: number;
  trainToHotelTransferMinutes: number;
  stationToCheckInMinutes: number;
  airportTransferBeforeFlightMinutes: number;
  /** HH:MM */
  firstNightCutoff: string;
}

export const DEFAULT_TRIP_SCHEDULE_SETTINGS: TripScheduleSettings = {
  arrivalTransferAfterLandingMinutes: 60,
  checkInAfterTransferMinutes: 120,
  checkOutBeforeDepartureMinutes: 30,
  intercityDepartureTime: '10:00',
  busToCheckInMinutes: 480,
  trainStationTransferBeforeMinutes: 180,
  trainToHotelTransferMinutes: 180,
  stationToCheckInMinutes: 60,
  airportTransferBeforeFlightMinutes: 420,
  firstNightCutoff: DEFAULT_FIRST_NIGHT_CUTOFF,
};

const MAX_MINUTES = 1440;
const CLOCK_TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const HOURS_AND_MINUTES_LENGTH = 5;

function minutesOr(value: unknown, fallback: number): number {
  const isUsable = Number.isInteger(value) && Number(value) >= 0 && Number(value) <= MAX_MINUTES;
  return isUsable ? Number(value) : fallback;
}

function clockTimeOr(value: unknown, fallback: string): string {
  return typeof value === 'string' && CLOCK_TIME.test(value)
    ? value.slice(0, HOURS_AND_MINUTES_LENGTH)
    : fallback;
}

/** The settings of an organization; a missing or unusable field gets its default. */
export function tripScheduleSettingsOf(
  row: Partial<TripSettings> | null | undefined,
): TripScheduleSettings {
  const stored = row ?? {};
  const defaults = DEFAULT_TRIP_SCHEDULE_SETTINGS;
  return {
    arrivalTransferAfterLandingMinutes: minutesOr(
      stored.arrival_transfer_after_landing_minutes,
      defaults.arrivalTransferAfterLandingMinutes,
    ),
    checkInAfterTransferMinutes: minutesOr(
      stored.check_in_after_transfer_minutes,
      defaults.checkInAfterTransferMinutes,
    ),
    checkOutBeforeDepartureMinutes: minutesOr(
      stored.check_out_before_departure_minutes,
      defaults.checkOutBeforeDepartureMinutes,
    ),
    intercityDepartureTime: clockTimeOr(
      stored.intercity_departure_time,
      defaults.intercityDepartureTime,
    ),
    busToCheckInMinutes: minutesOr(stored.bus_to_check_in_minutes, defaults.busToCheckInMinutes),
    trainStationTransferBeforeMinutes: minutesOr(
      stored.train_station_transfer_before_minutes,
      defaults.trainStationTransferBeforeMinutes,
    ),
    trainToHotelTransferMinutes: minutesOr(
      stored.train_to_hotel_transfer_minutes,
      defaults.trainToHotelTransferMinutes,
    ),
    stationToCheckInMinutes: minutesOr(
      stored.station_to_check_in_minutes,
      defaults.stationToCheckInMinutes,
    ),
    airportTransferBeforeFlightMinutes: minutesOr(
      stored.airport_transfer_before_flight_minutes,
      defaults.airportTransferBeforeFlightMinutes,
    ),
    firstNightCutoff: firstNightCutoff(stored.first_night_cutoff_time),
  };
}
