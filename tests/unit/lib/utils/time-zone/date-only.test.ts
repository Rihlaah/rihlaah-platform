import { afterEach, describe, expect, it } from 'vitest';

import {
  addDaysToDateOnly,
  dateOnlyToUtcMs,
  diffDateOnlyDays,
  formatDateOnly,
} from '@/lib/utils/time-zone/date-only';

const ORIGINAL_TZ = process.env.TZ;
const DEC_5_MIDNIGHT_UTC = Date.parse('2026-12-05T00:00:00Z');
const PROCESS_TIME_ZONES = ['Europe/Amsterdam', 'Asia/Riyadh', 'America/Los_Angeles'];

afterEach(() => {
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

describe.each(PROCESS_TIME_ZONES)('with the process time zone %s', (processZone) => {
  it('formats a date-only value as the same calendar day', () => {
    process.env.TZ = processZone;
    expect(formatDateOnly('2026-12-05', { day: '2-digit', month: 'short' })).toBe('05 dec');
    expect(formatDateOnly('2026-08-03', { day: 'numeric', month: 'long', year: 'numeric' })).toBe(
      '3 augustus 2026',
    );
    expect(formatDateOnly('2026-01-01', { weekday: 'long' })).toBe('donderdag');
  });

  it('adds days across a DST change without shifting the day', () => {
    process.env.TZ = processZone;
    expect(addDaysToDateOnly('2027-03-27', 2)).toBe('2027-03-29');
    expect(addDaysToDateOnly('2026-10-24', 2)).toBe('2026-10-26');
    expect(addDaysToDateOnly('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysToDateOnly('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('counts the days between two date-only values', () => {
    process.env.TZ = processZone;
    expect(diffDateOnlyDays('2027-03-27', '2027-03-29')).toBe(2);
    expect(diffDateOnlyDays('2026-12-20', '2026-12-19')).toBe(-1);
    expect(diffDateOnlyDays('2026-12-19', '2026-12-19')).toBe(0);
  });

  it('reads a date-only value as UTC midnight', () => {
    process.env.TZ = processZone;
    expect(dateOnlyToUtcMs('2026-12-05')).toBe(DEC_5_MIDNIGHT_UTC);
  });
});

describe('unusable date-only input', () => {
  it('returns null or an empty string, never a shifted day', () => {
    expect(dateOnlyToUtcMs('2026-02-30')).toBeNull();
    expect(dateOnlyToUtcMs('05-12-2026')).toBeNull();
    expect(dateOnlyToUtcMs('')).toBeNull();
    expect(dateOnlyToUtcMs(null)).toBeNull();
    expect(addDaysToDateOnly('nope', 1)).toBeNull();
    expect(diffDateOnlyDays('2026-12-05', 'nope')).toBeNull();
    expect(formatDateOnly('nope', { day: 'numeric' })).toBe('');
  });
});
