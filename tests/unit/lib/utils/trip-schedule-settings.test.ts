import { describe, expect, it } from 'vitest';

import {
  DEFAULT_TRIP_SCHEDULE_SETTINGS,
  tripScheduleSettingsOf,
} from '@/lib/utils/trip-schedule-settings';

// Card #853: the organization's times for the trip wizard.

describe('tripScheduleSettingsOf', () => {
  it.each([
    ['no row', null],
    ['no answer yet', undefined],
    ['a backend without the columns', {}],
  ])('gives the defaults for %s', (_case, row) => {
    expect(tripScheduleSettingsOf(row)).toEqual(DEFAULT_TRIP_SCHEDULE_SETTINGS);
  });

  it('reads every column and cuts the seconds off a time', () => {
    expect(
      tripScheduleSettingsOf({
        arrival_transfer_after_landing_minutes: 90,
        check_in_after_transfer_minutes: 0,
        check_out_before_departure_minutes: 45,
        intercity_departure_time: '14:30:00',
        bus_to_check_in_minutes: 360,
        train_station_transfer_before_minutes: 120,
        train_to_hotel_transfer_minutes: 150,
        station_to_check_in_minutes: 30,
        airport_transfer_before_flight_minutes: 300,
        first_night_cutoff_time: '06:00:00',
      }),
    ).toEqual({
      arrivalTransferAfterLandingMinutes: 90,
      checkInAfterTransferMinutes: 0,
      checkOutBeforeDepartureMinutes: 45,
      intercityDepartureTime: '14:30',
      busToCheckInMinutes: 360,
      trainStationTransferBeforeMinutes: 120,
      trainToHotelTransferMinutes: 150,
      stationToCheckInMinutes: 30,
      airportTransferBeforeFlightMinutes: 300,
      firstNightCutoff: '06:00',
    });
  });

  it('falls back per field for a value that cannot be used', () => {
    const settings = tripScheduleSettingsOf({
      bus_to_check_in_minutes: -5,
      check_in_after_transfer_minutes: 1441,
      intercity_departure_time: 'morning',
      station_to_check_in_minutes: 15,
    });
    expect(settings).toEqual({ ...DEFAULT_TRIP_SCHEDULE_SETTINGS, stationToCheckInMinutes: 15 });
  });
});
