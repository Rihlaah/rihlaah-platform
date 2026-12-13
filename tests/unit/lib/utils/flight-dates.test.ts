import { describe, expect, it } from 'vitest';

import { arrivalDateOf, arrivalDayOffset, arrivesNextDay } from '@/lib/utils/flight-dates';

describe('arrivesNextDay', () => {
  it('is true when the arrival clock time is earlier than the departure', () => {
    expect(arrivesNextDay('22:30', '04:15')).toBe(true);
  });

  it('is false when the arrival is later the same day', () => {
    expect(arrivesNextDay('08:00', '13:45')).toBe(false);
  });

  it('is false when departure and arrival times are equal', () => {
    expect(arrivesNextDay('10:00', '10:00')).toBe(false);
  });

  it('ignores seconds from database time values', () => {
    expect(arrivesNextDay('23:50:00', '00:10:00')).toBe(true);
  });

  it('is false when either time is missing', () => {
    expect(arrivesNextDay(null, '04:15')).toBe(false);
    expect(arrivesNextDay('22:30', undefined)).toBe(false);
    expect(arrivesNextDay('', '')).toBe(false);
  });
});

const AMSTERDAM = 'Europe/Amsterdam';
const RIYADH = 'Asia/Riyadh';

describe('arrivalDayOffset (card #681, bug 4)', () => {
  it('counts a night flight to Saudi Arabia as landing the next day (contract vector 2)', () => {
    expect(
      arrivalDayOffset({
        departure_date: '2026-12-19',
        departure_time: '23:30:00',
        departure_time_zone: RIYADH,
        arrival_time: '04:55:00',
        arrival_time_zone: AMSTERDAM,
      }),
    ).toBe(1);
  });

  it('keeps a same-day flight at zero (contract vector 1)', () => {
    expect(
      arrivalDayOffset({
        departure_date: '2026-12-05',
        departure_time: '10:25',
        departure_time_zone: AMSTERDAM,
        arrival_time: '18:40',
        arrival_time_zone: RIYADH,
      }),
    ).toBe(0);
  });

  it('does not add a day when the arrival clock is earlier but the date is the same', () => {
    // Auckland 20:00 -> Los Angeles 11:00 on the same calendar day (date line).
    expect(
      arrivalDayOffset({
        departure_date: '2026-12-05',
        departure_time: '20:00',
        departure_time_zone: 'Pacific/Auckland',
        arrival_time: '11:00',
        arrival_time_zone: 'America/Los_Angeles',
      }),
    ).toBe(0);
  });

  it('counts two days when the flight lands the day after the next', () => {
    expect(
      arrivalDayOffset({
        departure_date: '2026-12-05',
        departure_time: '22:00',
        departure_time_zone: 'America/Los_Angeles',
        arrival_time: '07:00',
        arrival_time_zone: 'Australia/Sydney',
      }),
    ).toBe(2);
  });

  it('falls back to the clock-time guess when a zone is unknown', () => {
    const night = { departure_date: '2026-12-05', departure_time: '22:30', arrival_time: '04:15' };
    expect(arrivalDayOffset({ ...night, departure_time_zone: AMSTERDAM })).toBe(1);
    expect(arrivalDayOffset({ ...night, arrival_time_zone: RIYADH })).toBe(1);
    expect(
      arrivalDayOffset({ departure_time: '08:00', arrival_time: '13:45', departure_date: null }),
    ).toBe(0);
  });

  it('falls back to the clock-time guess when the departure date is unknown', () => {
    expect(
      arrivalDayOffset({
        departure_date: null,
        departure_time: '23:30',
        departure_time_zone: RIYADH,
        arrival_time: '04:55',
        arrival_time_zone: AMSTERDAM,
      }),
    ).toBe(1);
  });
});

describe('arrivalDateOf', () => {
  it('moves the departure date by the day offset', () => {
    expect(
      arrivalDateOf({
        departure_date: '2026-12-19',
        departure_time: '23:30',
        departure_time_zone: RIYADH,
        arrival_time: '04:55',
        arrival_time_zone: AMSTERDAM,
      }),
    ).toBe('2026-12-20');
  });

  it('is null without a departure date', () => {
    expect(arrivalDateOf({ departure_time: '23:30', arrival_time: '04:55' })).toBeNull();
  });
});
