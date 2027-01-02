/* eslint-disable no-magic-numbers */
import { describe, expect, it } from 'vitest';

import {
  DEFAULT_TRIP_SCHEDULE_SETTINGS,
  tripScheduleColumnsOf,
  tripScheduleSettingsOf,
} from '@/lib/utils/trip-schedule-settings';

describe('tripScheduleSettingsOf (card #853)', () => {
  it.each([null, undefined, {}])('reads %s as the Rihlaah defaults', (row) => {
    expect(tripScheduleSettingsOf(row)).toEqual(DEFAULT_TRIP_SCHEDULE_SETTINGS);
  });

  it('has the defaults of the design', () => {
    expect(DEFAULT_TRIP_SCHEDULE_SETTINGS).toEqual({
      arrivalTransferAfterLandingMinutes: 60,
      checkInAfterTransferMinutes: 120,
      checkOutBeforeDepartureMinutes: 30,
      intercityDepartureTime: '10:00',
      busToCheckInMinutes: 480,
      trainStationTransferBeforeMinutes: 180,
      trainToHotelTransferMinutes: 180,
      stationToCheckInMinutes: 60,
      airportTransferBeforeFlightMinutes: 420,
      firstNightCutoff: '12:00',
    });
  });

  it('reads stored values, also 0, 1440 and times with seconds', () => {
    const settings = tripScheduleSettingsOf({
      arrival_transfer_after_landing_minutes: 0,
      airport_transfer_before_flight_minutes: 1440,
      intercity_departure_time: '08:15:00',
      first_night_cutoff_time: '09:30:00',
    });

    expect(settings).toMatchObject({
      arrivalTransferAfterLandingMinutes: 0,
      airportTransferBeforeFlightMinutes: 1440,
      intercityDepartureTime: '08:15',
      firstNightCutoff: '09:30',
      busToCheckInMinutes: 480,
    });
  });

  it.each([-1, 1441, 1.5, Number.NaN])('falls back to the default for %s minutes', (minutes) => {
    const settings = tripScheduleSettingsOf({ bus_to_check_in_minutes: minutes });

    expect(settings.busToCheckInMinutes).toBe(480);
  });

  it('falls back to the default for an unreadable time', () => {
    const settings = tripScheduleSettingsOf({ intercity_departure_time: '25:00' });

    expect(settings.intercityDepartureTime).toBe('10:00');
  });
});

describe('tripScheduleColumnsOf', () => {
  it('writes the columns that read back as the same times', () => {
    const settings = {
      ...DEFAULT_TRIP_SCHEDULE_SETTINGS,
      stationToCheckInMinutes: 45,
      intercityDepartureTime: '11:00',
    };

    expect(tripScheduleSettingsOf(tripScheduleColumnsOf(settings))).toEqual(settings);
  });

  it('leaves the first night limit to its own column', () => {
    const columns = tripScheduleColumnsOf(DEFAULT_TRIP_SCHEDULE_SETTINGS);

    expect(columns).not.toHaveProperty('first_night_cutoff_time');
    expect(Object.keys(columns)).toHaveLength(9);
  });
});
