import { afterEach, describe, expect, it } from 'vitest';

import {
  DEFAULT_ORGANIZATION_TIME_ZONE,
  formatDateLong,
  formatDateNumeric,
  formatDateShortWeekday,
  formatDateTimeNumeric,
} from '@/lib/utils/date-time';
import { calculateNights } from '@/lib/utils/date-utils';

const ORIGINAL_TZ = process.env.TZ;
const HOST_TIME_ZONES = ['America/Los_Angeles', 'Asia/Riyadh', 'Europe/Amsterdam', 'UTC'];
// 2026-08-02T22:30:00Z is already 3 August (00:30) in Amsterdam (CEST).
const LATE_EVENING_UTC = '2026-08-02T22:30:00.000Z';

afterEach(() => {
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

describe.each(HOST_TIME_ZONES)('with the host time zone %s', (hostTimeZone) => {
  it('formats timestamps in Amsterdam', () => {
    process.env.TZ = hostTimeZone;
    expect(formatDateNumeric(LATE_EVENING_UTC)).toBe('03-08-2026');
    expect(formatDateTimeNumeric(LATE_EVENING_UTC)).toBe('03-08-2026 00:30');
    expect(formatDateLong(LATE_EVENING_UTC)).toBe('3 augustus 2026');
  });

  it('keeps the calendar day of date-only values', () => {
    process.env.TZ = hostTimeZone;
    expect(formatDateNumeric('2026-08-03')).toBe('03-08-2026');
    expect(formatDateLong('2026-08-03')).toBe('3 augustus 2026');
    const nightsBetweenThirdAndEleventh = 8;
    expect(calculateNights('2026-08-03', '2026-08-11')).toBe(nightsBetweenThirdAndEleventh);
  });
});

describe('explicit time zone', () => {
  it('uses the given zone instead of the default', () => {
    expect(formatDateTimeNumeric(LATE_EVENING_UTC, 'America/Los_Angeles')).toBe('02-08-2026 15:30');
  });

  it('exposes Amsterdam as the default', () => {
    expect(DEFAULT_ORGANIZATION_TIME_ZONE).toBe('Europe/Amsterdam');
  });
});

describe('empty and invalid input', () => {
  it('returns an empty string', () => {
    expect(formatDateNumeric(null)).toBe('');
    expect(formatDateNumeric('not a date')).toBe('');
    expect(formatDateTimeNumeric(undefined)).toBe('');
    expect(formatDateLong('')).toBe('');
  });
});

describe('formatDateShortWeekday', () => {
  it.each(HOST_TIME_ZONES)('formats a date-only value without shifting in %s', (zone) => {
    process.env.TZ = zone;
    expect(formatDateShortWeekday('2026-11-14')).toBe('za 14 nov');
    expect(formatDateShortWeekday('2026-11-29')).toBe('zo 29 nov');
  });

  it('returns an empty string for empty or invalid values', () => {
    expect(formatDateShortWeekday(null)).toBe('');
    expect(formatDateShortWeekday(undefined)).toBe('');
    expect(formatDateShortWeekday('not-a-date')).toBe('');
  });

  it('contains no dots', () => {
    expect(formatDateShortWeekday('2026-09-02')).not.toContain('.');
  });
});

describe('date-time in the reader language (card #703)', () => {
  it('keeps the Dutch output when no language is given', () => {
    expect(formatDateLong('2026-08-03', undefined, 'nl')).toBe('3 augustus 2026');
    expect(formatDateShortWeekday('2026-11-14', undefined, 'nl')).toBe('za 14 nov');
  });

  it('writes the long date in English and Arabic with Western digits', () => {
    expect(formatDateLong('2026-08-03', undefined, 'en')).toBe('3 August 2026');
    const arabic = formatDateLong('2026-08-03', undefined, 'ar');
    expect(arabic).toMatch(/^3 .+ 2026$/);
    expect(arabic).not.toMatch(/[٠-٩]/);
  });

  it('keeps the numeric date shape in every language', () => {
    expect(formatDateNumeric('2026-08-03', undefined, 'en')).toBe('03-08-2026');
    expect(formatDateTimeNumeric(LATE_EVENING_UTC, undefined, 'en')).toBe('03-08-2026 00:30');
  });

  it('keeps an Arabic numeric date one left-to-right run (it read "2026-08-03" before)', () => {
    expect(formatDateNumeric('2026-08-03', undefined, 'ar')).toBe('\u206603-08-2026\u2069');
    expect(formatDateTimeNumeric(LATE_EVENING_UTC, undefined, 'ar')).toBe(
      '\u206603-08-2026 00:30\u2069',
    );
  });

  it('writes the short weekday date in English', () => {
    expect(formatDateShortWeekday('2026-11-14', undefined, 'en')).toBe('sat 14 nov');
  });
});
