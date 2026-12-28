import { afterEach, describe, expect, it } from 'vitest';

import {
  flightTiming,
  formatDayOffset,
  formatFlightDuration,
} from '@/lib/utils/time-zone/flight-timing';

const ORIGINAL_TZ = process.env.TZ;
const PROCESS_TIME_ZONES = ['Europe/Amsterdam', 'Asia/Riyadh', 'America/Los_Angeles'];

const AMSTERDAM_TO_RIYADH_MINUTES = 375; // 6 u 15 min
const RIYADH_TO_AMSTERDAM_MINUTES = 445; // 7 u 25 min
const AMSTERDAM_TO_NEW_YORK_MINUTES = 490; // 8 u 10 min
const TOKYO_TO_LOS_ANGELES_MINUTES = 570; // 9 u 30 min
const EIGHT_HOURS = 480;
const FORTY_FIVE_MINUTES = 45;
const TWO_DAYS = 2;

afterEach(() => {
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

describe.each(PROCESS_TIME_ZONES)('with the process time zone %s', (processZone) => {
  it('vector 1: Amsterdam 10:25 -> Riyadh 18:40 takes 6 u 15 min, same day', () => {
    process.env.TZ = processZone;
    expect(
      flightTiming({
        departureDate: '2026-12-05',
        departureTime: '10:25',
        departureZone: 'Europe/Amsterdam',
        arrivalTime: '18:40',
        arrivalZone: 'Asia/Riyadh',
      }),
    ).toEqual({
      arrivalDate: '2026-12-05',
      dayOffset: 0,
      durationMinutes: AMSTERDAM_TO_RIYADH_MINUTES,
    });
  });

  it('vector 2: Riyadh 23:30 -> Amsterdam 04:55 takes 7 u 25 min and lands the next day', () => {
    process.env.TZ = processZone;
    expect(
      flightTiming({
        departureDate: '2026-12-19',
        departureTime: '23:30',
        departureZone: 'Asia/Riyadh',
        arrivalTime: '04:55',
        arrivalZone: 'Europe/Amsterdam',
      }),
    ).toEqual({
      arrivalDate: '2026-12-20',
      dayOffset: 1,
      durationMinutes: RIYADH_TO_AMSTERDAM_MINUTES,
    });
  });

  it('vector 3: Amsterdam 10:00 -> New York 12:10 in July takes 8 u 10 min', () => {
    process.env.TZ = processZone;
    expect(
      flightTiming({
        departureDate: '2026-07-01',
        departureTime: '10:00',
        departureZone: 'Europe/Amsterdam',
        arrivalTime: '12:10',
        arrivalZone: 'America/New_York',
      }),
    ).toEqual({
      arrivalDate: '2026-07-01',
      dayOffset: 0,
      durationMinutes: AMSTERDAM_TO_NEW_YORK_MINUTES,
    });
  });
});

describe('flightTiming when a leg crosses the date line backwards', () => {
  it('reports a negative day offset when the arrival wall clock is on the day before', () => {
    const timing = flightTiming({
      departureDate: '2026-12-05',
      departureTime: '00:30',
      departureZone: 'Asia/Tokyo',
      arrivalTime: '17:00',
      arrivalZone: 'America/Los_Angeles',
    });
    expect(timing).toEqual({
      arrivalDate: '2026-12-04',
      dayOffset: -1,
      durationMinutes: TOKYO_TO_LOS_ANGELES_MINUTES,
    });
  });
});

describe('flightTiming without enough information', () => {
  const known = {
    departureDate: '2026-12-05',
    departureTime: '10:25',
    departureZone: 'Europe/Amsterdam',
    arrivalTime: '18:40',
    arrivalZone: 'Asia/Riyadh',
  };

  it('returns null when a zone is unknown', () => {
    expect(flightTiming({ ...known, departureZone: null })).toBeNull();
    expect(flightTiming({ ...known, arrivalZone: undefined })).toBeNull();
    expect(flightTiming({ ...known, arrivalZone: 'Mars/Olympus_Mons' })).toBeNull();
  });

  it('returns null when a date or time is missing or malformed', () => {
    expect(flightTiming({ ...known, departureDate: null })).toBeNull();
    expect(flightTiming({ ...known, departureTime: '' })).toBeNull();
    expect(flightTiming({ ...known, arrivalTime: 'later' })).toBeNull();
  });

  it('accepts database times with seconds', () => {
    expect(flightTiming({ ...known, departureTime: '10:25:00', arrivalTime: '18:40:00' })).toEqual({
      arrivalDate: '2026-12-05',
      dayOffset: 0,
      durationMinutes: AMSTERDAM_TO_RIYADH_MINUTES,
    });
  });
});

describe('formatFlightDuration', () => {
  it('writes hours and minutes in Dutch', () => {
    expect(formatFlightDuration(AMSTERDAM_TO_RIYADH_MINUTES)).toBe('6 u 15 min');
    expect(formatFlightDuration(EIGHT_HOURS)).toBe('8 u');
    expect(formatFlightDuration(FORTY_FIVE_MINUTES)).toBe('45 min');
  });
});

describe('formatDayOffset', () => {
  it('writes the day marker of the flight card', () => {
    expect(formatDayOffset(0)).toBe('');
    expect(formatDayOffset(1)).toBe('+1 dag');
    expect(formatDayOffset(TWO_DAYS)).toBe('+2 dagen');
    expect(formatDayOffset(-1)).toBe('−1 dag');
  });
});
