import { describe, expect, it } from 'vitest';

import { dutchText } from '@/lib/i18n/dutch-text';
import {
  formatCalendarDate,
  formatCalendarDateRange,
  formatCalendarSpan,
  formatCurrency,
  formatDateRangeText,
  formatDateTime,
  formatDaysAgo,
  formatNumber,
  formatTime,
} from '@/lib/i18n/format';

// Card #703 (CONTRACT sections 1 and 4): one formatting module per app. Dutch
// output stays what the app showed before; Arabic uses Western digits and the
// Gregorian calendar with Arabic month names.

const NON_ASCII_DIGITS = /[٠-٩۰-۹]/;
const AMOUNT = 1234.5;
const MOMENT = new Date('2027-04-10T16:05:00Z');

describe('formatCalendarDate', () => {
  it('keeps the Dutch long date', () => {
    expect(formatCalendarDate('2027-05-01', 'nl')).toBe('1 mei 2027');
    expect(formatCalendarDate('2027-05-01', 'nl', 'dayMonth')).toBe('1 mei');
  });

  it('formats English and Arabic long dates', () => {
    expect(formatCalendarDate('2027-05-01', 'en')).toBe('1 May 2027');
    expect(formatCalendarDate('2027-01-01', 'ar')).toBe('1 يناير 2027');
  });

  it('never shifts a calendar date by the time zone', () => {
    expect(formatCalendarDate('2027-01-01T00:00:00', 'nl')).toBe('1 januari 2027');
  });

  it('returns the input when it is not a date', () => {
    expect(formatCalendarDate('later', 'nl')).toBe('later');
  });
});

describe('formatCalendarDateRange', () => {
  it('shows the year once inside one year, as before', () => {
    expect(formatCalendarDateRange('2027-05-01', '2027-05-25', 'nl')).toBe('1 mei – 25 mei 2027');
  });

  it('shows both years across a year end', () => {
    expect(formatCalendarDateRange('2026-12-30', '2027-01-05', 'en')).toBe(
      '30 December 2026 – 5 January 2027',
    );
  });
});

describe('formatCalendarSpan', () => {
  const span = (start: string | null, end: string | null, impliedYear?: string) =>
    formatCalendarSpan({ start, end }, 'nl', impliedYear).replace(/\s/g, ' ');

  it('writes one phrase for a span, leaving out the year the reader already has', () => {
    expect(span('2027-05-07', '2027-05-21', '2027')).toBe('7–21 mei');
    expect(span('2027-05-07', '2027-05-21')).toBe('7–21 mei 2027');
    expect(span('2027-05-30', '2027-06-09', '2027')).toBe('30 mei – 9 juni');
    expect(span('2026-12-28', '2027-01-03', '2027')).toBe('28 december 2026 – 3 januari 2027');
  });

  it('writes one date when only one is known, and nothing without any', () => {
    expect(span('2027-05-07', null)).toBe('7 mei 2027');
    expect(span(null, '2027-05-21', '2027')).toBe('21 mei');
    expect(span('2027-05-07', '2027-05-07')).toBe('7 mei 2027');
    expect(span(null, null)).toBe('');
  });
});

describe('numbers and money', () => {
  it('keeps the Dutch euro format', () => {
    // Intl puts a no-break space after the euro sign, as the old nl-NL code did.
    expect(formatCurrency(100, 'nl')).toBe('€\u00a0100,00');
    expect(formatNumber(AMOUNT, 'nl')).toBe('1.234,5');
  });

  it('formats English euros', () => {
    expect(formatCurrency(AMOUNT, 'en')).toBe('€1,234.50');
  });
});

describe('Arabic output uses ASCII digits only', () => {
  it.each([
    ['date', () => formatCalendarDate('2027-03-29', 'ar')],
    ['range', () => formatCalendarDateRange('2027-03-01', '2027-03-29', 'ar')],
    ['number', () => formatNumber(AMOUNT, 'ar')],
    ['currency', () => formatCurrency(AMOUNT, 'ar')],
    ['time', () => formatTime(MOMENT, 'ar')],
    ['date and time', () => formatDateTime(MOMENT, 'ar')],
  ])('%s', (_label, format) => {
    const output = format();
    expect(output).toMatch(/\d/);
    expect(output).not.toMatch(NON_ASCII_DIGITS);
  });
});

describe('times', () => {
  it('shows Amsterdam time by default, 24-hour', () => {
    expect(formatTime(MOMENT, 'nl')).toBe('18:05');
    expect(formatTime(MOMENT, 'en')).toBe('18:05');
  });

  it('accepts another time zone', () => {
    expect(formatTime(MOMENT, 'nl', 'Asia/Riyadh')).toBe('19:05');
  });
});

describe('formatDateRangeText', () => {
  const translate = dutchText('common');

  it('keeps the Dutch range exactly as it was', () => {
    expect(formatDateRangeText({ start: '13-01-2027', end: '23-01-2027' }, 'nl', translate)).toBe(
      '13-01-2027 t/m 23-01-2027',
    );
  });

  it('puts the word of the language between the dates and leaves English dates alone', () => {
    const english = (key: string, values?: Record<string, string | number>) =>
      key === 'dateRange' ? `${values?.start} to ${values?.end}` : key;

    expect(formatDateRangeText({ start: '13-01-2027', end: '23-01-2027' }, 'en', english)).toBe(
      '13-01-2027 to 23-01-2027',
    );
  });

  it('isolates each date from the right-to-left text around it in Arabic', () => {
    const arabic = (key: string, values?: Record<string, string | number>) =>
      key === 'dateRange' ? `${values?.start} حتى ${values?.end}` : key;

    expect(formatDateRangeText({ start: '13-01-2027', end: '23-01-2027' }, 'ar', arabic)).toBe(
      '\u2068' + '13-01-2027' + '\u2069 حتى \u2068' + '23-01-2027' + '\u2069',
    );
  });
});

describe('formatDaysAgo', () => {
  const NOW = new Date('2027-04-10T09:00:00');
  const lateOn = (day: string) => new Date(`2027-04-${day}T23:00:00`).toISOString();

  it('counts calendar days, with words for the latest ones', () => {
    expect(formatDaysAgo(lateOn('10'), 'nl', NOW)).toBe('vandaag');
    expect(formatDaysAgo(lateOn('09'), 'nl', NOW)).toBe('gisteren');
    expect(formatDaysAgo(lateOn('08'), 'nl', NOW)).toBe('2 dagen geleden');
    expect(formatDaysAgo(lateOn('08'), 'en', NOW)).toBe('2 days ago');
  });

  it('writes Western digits in Arabic', () => {
    expect(formatDaysAgo(lateOn('05'), 'ar', NOW)).not.toMatch(NON_ASCII_DIGITS);
  });
});
