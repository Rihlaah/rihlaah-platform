// Card #853: the organization's times for the schedule of a new trip. A value that is missing (the
// backend deploys separately) or invalid reads as the Rihlaah default.

import { DEFAULT_FIRST_NIGHT_CUTOFF, firstNightCutoff } from '@/lib/utils/hotel-night';
import { MINUTES_PER_HOUR } from '@/lib/utils/time-zone/time-constants';

import type { TripSettings } from '@/lib/types';

export type { RoomCountMode } from '@/lib/utils/room-count-mode';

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

export const MAX_SCHEDULE_MINUTES = 24 * MINUTES_PER_HOUR;

const DURATION_COLUMNS = {
  arrivalTransferAfterLandingMinutes: 'arrival_transfer_after_landing_minutes',
  checkInAfterTransferMinutes: 'check_in_after_transfer_minutes',
  checkOutBeforeDepartureMinutes: 'check_out_before_departure_minutes',
  busToCheckInMinutes: 'bus_to_check_in_minutes',
  trainStationTransferBeforeMinutes: 'train_station_transfer_before_minutes',
  trainToHotelTransferMinutes: 'train_to_hotel_transfer_minutes',
  stationToCheckInMinutes: 'station_to_check_in_minutes',
  airportTransferBeforeFlightMinutes: 'airport_transfer_before_flight_minutes',
} as const;

export type ScheduleDurationKey = keyof typeof DURATION_COLUMNS;

const DURATION_KEYS = Object.keys(DURATION_COLUMNS) as ScheduleDurationKey[];

const CLOCK_TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

function isScheduleMinutes(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= 0 && Number(value) <= MAX_SCHEDULE_MINUTES;
}

function clockTimeOr(value: string | undefined, fallback: string): string {
  return value && CLOCK_TIME_PATTERN.test(value) ? value.slice(0, fallback.length) : fallback;
}

export function tripScheduleSettingsOf(
  row: Partial<TripSettings> | null | undefined,
): TripScheduleSettings {
  const settings = { ...DEFAULT_TRIP_SCHEDULE_SETTINGS };
  DURATION_KEYS.forEach((key) => {
    const stored = row?.[DURATION_COLUMNS[key]];
    if (isScheduleMinutes(stored)) {
      settings[key] = stored;
    }
  });
  settings.intercityDepartureTime = clockTimeOr(
    row?.intercity_departure_time,
    DEFAULT_TRIP_SCHEDULE_SETTINGS.intercityDepartureTime,
  );
  settings.firstNightCutoff = firstNightCutoff(row?.first_night_cutoff_time);
  return settings;
}

/** The `trip_settings` columns of the times, without the first night limit of card #854. */
export function tripScheduleColumnsOf(settings: TripScheduleSettings): Partial<TripSettings> {
  const columns: Partial<TripSettings> = {
    intercity_departure_time: settings.intercityDepartureTime,
  };
  DURATION_KEYS.forEach((key) => {
    columns[DURATION_COLUMNS[key]] = settings[key];
  });
  return columns;
}
