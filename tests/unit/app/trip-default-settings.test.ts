import { describe, expect, it } from 'vitest';

import { DEFAULT_TRIP_SCHEDULE_SETTINGS } from '@/lib/utils/trip-schedule-settings';

import type { TripSettings } from '@/lib/types';

import { scheduleExample } from '@/app/dashboard/organisator/reizen/instellingen/schedule-example';
import {
  isSavableDraft,
  settingsDraftOf,
  settingsUpdateOf,
} from '@/app/dashboard/organisator/reizen/instellingen/settings-draft';

const OLD_ROW: TripSettings = {
  id: 'settings-1',
  organization_id: 'org-1',
  max_group_size: 15,
  notify_on_schedule_change: true,
  show_schedule_days_before_departure: 7,
  send_survey_days_after_trip: 1,
  auto_deactivate_pilgrims_days_after_trip: 14,
  payment_reminder_days_before_departure: 21,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};
const NEW_ROW: TripSettings = { ...OLD_ROW, arrival_transfer_after_landing_minutes: 60 };

const linesOf = (transport: 'bus' | 'train', overrides = {}) =>
  scheduleExample({ ...DEFAULT_TRIP_SCHEDULE_SETTINGS, ...overrides }, transport).map(({ lines }) =>
    lines.map(({ time, label }) => `${time} ${label}`),
  );

describe('schedule example (card #853)', () => {
  it('gives the times of the design for the bus', () => {
    expect(linesOf('bus')).toEqual([
      ['02:40 landing', '03:40 busToHotel', '05:40 checkInNightBefore'],
      ['09:30 checkOutMedina', '10:00 busToMecca', '18:00 checkInMecca'],
      ['00:30 checkOutMecca', '01:00 busToAirport', '08:00 flightHome'],
    ]);
  });

  it('goes by the station for the train', () => {
    expect(linesOf('train')[1]).toEqual([
      '06:30 checkOutMedina',
      '07:00 busToStation',
      '10:00 trainToMecca',
      '13:00 busToHotel',
      '14:00 checkInMecca',
    ]);
  });

  it('drops the night before for a limit before the landing', () => {
    expect(linesOf('bus', { firstNightCutoff: '02:00' })[0][2]).toBe('05:40 checkIn');
  });

  it('counts back over midnight', () => {
    const lines = linesOf('bus', { airportTransferBeforeFlightMinutes: 480 });

    expect(lines[2][0]).toBe('23:30 checkOutMecca');
  });
});

describe('trip default settings draft', () => {
  it('leaves the new columns out while the backend does not have them', () => {
    const update = settingsUpdateOf(settingsDraftOf(OLD_ROW), OLD_ROW);

    expect(settingsDraftOf(OLD_ROW).roomCountMode).toBe('fixed');
    expect(update).toMatchObject({ max_group_size: 15, first_night_cutoff_time: '12:00' });
    expect(update).not.toHaveProperty('room_count_mode');
    expect(update).not.toHaveProperty('bus_to_check_in_minutes');
  });

  it('saves the times and the room choice once they exist', () => {
    const draft = settingsDraftOf(NEW_ROW);
    draft.durations.busToCheckInMinutes = '7:45';

    expect(settingsUpdateOf(draft, NEW_ROW)).toMatchObject({
      bus_to_check_in_minutes: 465,
      intercity_departure_time: '10:00',
      room_count_mode: 'from_bookings',
    });
  });

  it('cannot be saved with an unreadable duration', () => {
    const draft = settingsDraftOf(NEW_ROW);
    draft.durations.busToCheckInMinutes = '7:';

    expect(isSavableDraft(draft)).toBe(false);
  });
});
