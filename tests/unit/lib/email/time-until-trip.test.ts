import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { emailLanguageFor } from '@/lib/email/email-language';
import { calculateTimeUntilTrip, tripCountdownOf } from '@/lib/email/time-until-trip';

// Fixed "today" for every test in this file: 15 Jan 2026, local time.
// A date-time string (no 'Z') is parsed as local time, unlike a date-only
// ("2026-01-15") string, which the spec parses as UTC.
const TODAY = new Date('2026-01-15T09:00:00');

const FIVE_WEEKS_IN_DAYS = 35;
const TWO_WEEKS_IN_DAYS = 14;
const THREE_WEEKS_IN_DAYS = 21;
const THIRTEEN_DAYS = 13;
const ONE_DAY = 1;
const TODAY_IN_DAYS = 0;
const FIVE_DAYS_AGO = -5;

function isoDaysFromToday(days: number): string {
  const target = new Date(TODAY);
  target.setDate(target.getDate() + days);
  target.setHours(0, 0, 0, 0);
  return target.toISOString();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(TODAY);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('calculateTimeUntilTrip', () => {
  it('formats a trip several weeks out as "N weken"', () => {
    expect(calculateTimeUntilTrip(isoDaysFromToday(FIVE_WEEKS_IN_DAYS))).toBe('5 weken');
  });

  it('formats exactly 14 days out as "2 weken"', () => {
    expect(calculateTimeUntilTrip(isoDaysFromToday(TWO_WEEKS_IN_DAYS))).toBe('2 weken');
  });

  it('formats 21 days out as "3 weken"', () => {
    expect(calculateTimeUntilTrip(isoDaysFromToday(THREE_WEEKS_IN_DAYS))).toBe('3 weken');
  });

  it('formats 13 days out as "13 dagen"', () => {
    expect(calculateTimeUntilTrip(isoDaysFromToday(THIRTEEN_DAYS))).toBe('13 dagen');
  });

  it('formats 1 day out as "1 dag"', () => {
    expect(calculateTimeUntilTrip(isoDaysFromToday(ONE_DAY))).toBe('1 dag');
  });

  it('formats today (0 days out) as "0 dagen"', () => {
    expect(calculateTimeUntilTrip(isoDaysFromToday(TODAY_IN_DAYS))).toBe('0 dagen');
  });

  it('formats a past date as "binnenkort"', () => {
    expect(calculateTimeUntilTrip(isoDaysFromToday(FIVE_DAYS_AGO))).toBe('binnenkort');
  });

  it('formats an unparseable Dutch date string as "binnenkort"', () => {
    expect(calculateTimeUntilTrip('12 oktober 2026')).toBe('binnenkort');
  });

  it('formats the "Onbekend" placeholder as "binnenkort"', () => {
    expect(calculateTimeUntilTrip('Onbekend')).toBe('binnenkort');
  });

  it('still formats a Dutch month name that happens to prefix-match English (V8 quirk)', () => {
    // "september" parses because its first three letters ("sep") happen to
    // match the English three-letter month token V8's legacy date parser
    // looks for — unlike "oktober" above. This documents that quirk rather
    // than relying on it: real callers should always pass an ISO date.
    expect(calculateTimeUntilTrip('12 september 2026')).toBe('34 weken');
  });
});

describe('calculateTimeUntilTrip in other languages (card #703)', () => {
  it('speaks English', async () => {
    const { translate } = await emailLanguageFor('en');

    expect(calculateTimeUntilTrip(isoDaysFromToday(ONE_DAY), translate)).toBe('1 day');
    expect(calculateTimeUntilTrip(isoDaysFromToday(THREE_WEEKS_IN_DAYS), translate)).toBe(
      '3 weeks',
    );
    expect(calculateTimeUntilTrip(isoDaysFromToday(FIVE_DAYS_AGO), translate)).toBe('soon');
  });

  it('speaks Arabic with its plural forms and Western digits', async () => {
    const { translate } = await emailLanguageFor('ar');

    expect(calculateTimeUntilTrip(isoDaysFromToday(ONE_DAY), translate)).toBe('يوم واحد');
    expect(calculateTimeUntilTrip(isoDaysFromToday(THIRTEEN_DAYS), translate)).toBe('13 يوما');
    expect(calculateTimeUntilTrip(isoDaysFromToday(THREE_WEEKS_IN_DAYS), translate)).toBe(
      '3 أسابيع',
    );
  });

  it('tells a past or unknown date apart as soon', () => {
    expect(tripCountdownOf(isoDaysFromToday(FIVE_DAYS_AGO))).toEqual({ unit: 'soon' });
    expect(tripCountdownOf('Onbekend')).toEqual({ unit: 'soon' });
    expect(tripCountdownOf(isoDaysFromToday(THIRTEEN_DAYS))).toEqual({ unit: 'days', count: 13 });
  });
});
