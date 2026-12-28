/* eslint-disable no-magic-numbers -- literal day counts and dates are the test fixtures */
import { describe, expect, it } from 'vitest';

import {
  addOneYear,
  daysBetweenDates,
  daysSince,
  daysUntil,
  formatDateNl,
  formatDaysSinceRequested,
  formatDaysUntilDeparture,
  formatMonthYearNl,
  getAmsterdamToday,
  getDefaultVisaExpiryDate,
  isVisaExpired,
  isWithinUrgencyWindow,
  startOfToday,
} from '@/lib/visa/visa-dates';

const TODAY = new Date(2026, 2, 10); // 10 March 2026, local midnight

describe('formatDateNl in Arabic (card #703)', () => {
  it('is one left-to-right run, so the year does not move to the front', () => {
    expect(formatDateNl('2026-03-04', 'ar')).toBe('\u206604-03-2026\u2069');
    expect(formatDateNl('2026-03-04', 'en')).toBe('04-03-2026');
  });
});

describe('formatDateNl', () => {
  it('formats a date-only string zero-padded', () => {
    expect(formatDateNl('2026-03-04')).toBe('04-03-2026');
  });

  it('formats a full timestamp', () => {
    expect(formatDateNl('2026-11-25T12:00:00Z')).toBe('25-11-2026');
  });

  it('returns an empty string for empty or invalid input', () => {
    expect(formatDateNl(null)).toBe('');
    expect(formatDateNl(undefined)).toBe('');
    expect(formatDateNl('')).toBe('');
    expect(formatDateNl('not a date')).toBe('');
  });
});

describe('formatMonthYearNl', () => {
  it('uses lowercase Dutch month names', () => {
    expect(formatMonthYearNl('2026-03-01')).toBe('maart 2026');
    expect(formatMonthYearNl('2025-12-15T12:00:00Z')).toBe('december 2025');
  });

  it('returns an empty string for invalid input', () => {
    expect(formatMonthYearNl('garbage')).toBe('');
  });
});

describe('day arithmetic', () => {
  it('startOfToday drops the time of day', () => {
    expect(startOfToday(new Date(2026, 2, 10, 15, 30))).toEqual(TODAY);
  });

  it('daysBetweenDates counts calendar days across a DST change', () => {
    expect(daysBetweenDates('2026-03-28', '2026-03-30')).toBe(2);
    expect(daysBetweenDates('2026-03-30', '2026-03-28')).toBe(-2);
    expect(Number.isNaN(daysBetweenDates('x', '2026-03-28'))).toBe(true);
  });

  it('daysUntil is relative to the given today', () => {
    expect(daysUntil('2026-03-10', TODAY)).toBe(0);
    expect(daysUntil('2026-03-24', TODAY)).toBe(14);
    expect(daysUntil('2026-03-09', TODAY)).toBe(-1);
  });

  it('daysSince is never negative', () => {
    expect(daysSince('2026-03-07T12:00:00Z', TODAY)).toBe(3);
    expect(daysSince('2026-03-10T12:00:00Z', TODAY)).toBe(0);
    expect(daysSince('2026-03-12T12:00:00Z', TODAY)).toBe(0);
    expect(daysSince('invalid', TODAY)).toBe(0);
  });
});

describe('isWithinUrgencyWindow', () => {
  it.each([
    ['2026-03-10', false], // 0 days: departs today
    ['2026-03-11', true], // 1 day
    ['2026-03-24', true], // 14 days
    ['2026-03-25', false], // 15 days
  ])('%s → %s', (startDate, expected) => {
    expect(isWithinUrgencyWindow(startDate, TODAY)).toBe(expected);
  });
});

describe('label formatters', () => {
  it('formatDaysUntilDeparture', () => {
    expect(formatDaysUntilDeparture(0)).toBe('vertrekt vandaag');
    expect(formatDaysUntilDeparture(1)).toBe('vertrekt over 1 dag');
    expect(formatDaysUntilDeparture(5)).toBe('vertrekt over 5 dagen');
  });

  it('formatDaysSinceRequested', () => {
    expect(formatDaysSinceRequested(0)).toBe('Aangevraagd sinds 0 dagen');
    expect(formatDaysSinceRequested(1)).toBe('Aangevraagd sinds 1 dag');
    expect(formatDaysSinceRequested(12)).toBe('Aangevraagd sinds 12 dagen');
  });
});

describe('isVisaExpired', () => {
  it('is false for a future date and for today', () => {
    expect(isVisaExpired('2026-03-11', TODAY)).toBe(false);
    expect(isVisaExpired('2026-03-10', TODAY)).toBe(false);
  });

  it('is true for a past date', () => {
    expect(isVisaExpired('2026-03-09', TODAY)).toBe(true);
  });
});

describe('addOneYear', () => {
  it('keeps the same day and month', () => {
    expect(addOneYear('2026-11-24')).toBe('2027-11-24');
    expect(addOneYear('2027-12-31')).toBe('2028-12-31');
    expect(addOneYear('2027-02-28')).toBe('2028-02-28');
  });

  it('turns 29 February into 28 February of the next year, not 1 March', () => {
    expect(addOneYear('2028-02-29')).toBe('2029-02-28');
  });

  it('returns an empty string for invalid input', () => {
    expect(addOneYear('')).toBe('');
  });
});

describe('getAmsterdamToday', () => {
  it('uses the Amsterdam calendar day, not UTC, late in the evening (winter, UTC+1)', () => {
    expect(getAmsterdamToday(new Date('2026-11-24T23:30:00Z'))).toBe('2026-11-25');
  });

  it('uses the Amsterdam calendar day in summer (UTC+2)', () => {
    expect(getAmsterdamToday(new Date('2026-07-10T22:30:00Z'))).toBe('2026-07-11');
    expect(getAmsterdamToday(new Date('2026-07-10T21:30:00Z'))).toBe('2026-07-10');
  });
});

describe('getDefaultVisaExpiryDate', () => {
  it('is today plus one year', () => {
    expect(getDefaultVisaExpiryDate(new Date('2026-11-24T10:00:00Z'))).toBe('2027-11-24');
  });

  it('rolls over at Amsterdam midnight', () => {
    expect(getDefaultVisaExpiryDate(new Date('2026-11-24T22:59:00Z'))).toBe('2027-11-24');
    expect(getDefaultVisaExpiryDate(new Date('2026-11-24T23:00:00Z'))).toBe('2027-11-25');
  });

  it('handles 29 February in Amsterdam', () => {
    expect(getDefaultVisaExpiryDate(new Date('2028-02-29T12:00:00Z'))).toBe('2029-02-28');
    expect(getDefaultVisaExpiryDate(new Date('2028-02-28T23:30:00Z'))).toBe('2029-02-28');
  });
});
