import { isolateAsLeftToRight, isolateLeftToRight } from './bidi';
import { type EnabledLocale, intlTagOf } from './locale-registry';

import type { Translate } from './translate';

// Card #703 (CONTRACT section 4): the one place that formats dates, times,
// numbers and money for a locale. Every formatter gets the registry's Intl tag,
// so Arabic shows Western digits and the Gregorian calendar. Do not add new
// hard-coded 'nl-NL' formatting on translated surfaces; call these instead.

export type CalendarDateStyle = 'long' | 'dayMonth' | 'numeric';

/** The organisation's base time zone; trips may pass their own. */
export const DEFAULT_TIME_ZONE = 'Europe/Amsterdam';

const YEAR_LENGTH = 4;
const CALENDAR_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})/;

const CALENDAR_DATE_OPTIONS: Record<CalendarDateStyle, Intl.DateTimeFormatOptions> = {
  long: { day: 'numeric', month: 'long', year: 'numeric' },
  dayMonth: { day: 'numeric', month: 'long' },
  numeric: { day: '2-digit', month: '2-digit', year: 'numeric' },
};

function calendarDateOf(isoDate: string): Date | null {
  const match = CALENDAR_DATE_PATTERN.exec(isoDate);
  if (!match) {
    return null;
  }
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

/**
 * A calendar date ("2027-05-01", or the date part of a timestamp) without a
 * time zone shift: "1 mei 2027", "1 May 2027", "1 مايو 2027". The numeric style is one
 * left-to-right run in Arabic ("13/01/2027" does not turn into "2027/01/13").
 */
export function formatCalendarDate(
  isoDate: string,
  locale: EnabledLocale,
  style: CalendarDateStyle = 'long',
): string {
  const date = calendarDateOf(isoDate);
  if (!date) {
    return isoDate;
  }
  const options = { ...CALENDAR_DATE_OPTIONS[style], timeZone: 'UTC' };
  const text = new Intl.DateTimeFormat(intlTagOf(locale), options).format(date);
  return style === 'numeric' ? isolateAsLeftToRight(text, locale) : text;
}

function yearOf(isoDate: string): string {
  return isoDate.slice(0, YEAR_LENGTH);
}

/** "1 mei – 25 mei 2027": the year shows once when both dates share it. */
export function formatCalendarDateRange(
  startDate: string,
  endDate: string,
  locale: EnabledLocale,
): string {
  const end = formatCalendarDate(endDate, locale);
  const sameYear = yearOf(startDate) === yearOf(endDate);
  const start = formatCalendarDate(startDate, locale, sameYear ? 'dayMonth' : 'long');
  return `${start} – ${end}`;
}

/**
 * A span of calendar dates as one phrase: "7–21 mei 2027", "5 mei – 9 juni 2027". One date when
 * only one end is known. `impliedYear` is left out: the reader has it from a title.
 */
export function formatCalendarSpan(
  span: { start: string | null; end: string | null },
  locale: EnabledLocale,
  impliedYear?: string | null,
): string {
  const [first, last = first] = [span.start, span.end]
    .map((isoDate) => (isoDate ? calendarDateOf(isoDate) : null))
    .filter((date) => date !== null);
  if (!first) {
    return '';
  }
  const needsYear = [first, last].some((date) => String(date.getUTCFullYear()) !== impliedYear);
  const year = needsYear ? ('numeric' as const) : undefined;
  const options = { day: 'numeric', month: 'long', year, timeZone: 'UTC' } as const;
  return new Intl.DateTimeFormat(intlTagOf(locale), options).formatRange(first, last);
}

/**
 * Two already formatted dates as one range: "13-01-2027 t/m 23-01-2027". The
 * word between them comes from `common.dateRange` (`translate` is the `common`
 * translator); in Arabic each date is isolated, so the digits keep their order
 * inside the right-to-left sentence. Dutch and English come back unchanged.
 */
export function formatDateRangeText(
  range: { start: string; end: string },
  locale: EnabledLocale,
  translate: Translate,
): string {
  return translate('dateRange', {
    start: isolateLeftToRight(range.start, locale),
    end: isolateLeftToRight(range.end, locale),
  });
}

/** "05 dec": day and short month of a date read in the browser's own zone, lowercase. */
export function formatDayMonthShort(date: Date, locale: EnabledLocale): string {
  const options: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short' };
  return new Intl.DateTimeFormat(intlTagOf(locale), options).format(date).toLowerCase();
}

/** "18:05" (24-hour) in the given zone. */
export function formatTime(
  moment: Date | string,
  locale: EnabledLocale,
  timeZone: string = DEFAULT_TIME_ZONE,
): string {
  const options: Intl.DateTimeFormatOptions = {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  };
  return new Intl.DateTimeFormat(intlTagOf(locale), options).format(new Date(moment));
}

/** A moment as date plus time in the given zone: "10 april 2027 om 18:05". */
export function formatDateTime(
  moment: Date | string,
  locale: EnabledLocale,
  timeZone: string = DEFAULT_TIME_ZONE,
): string {
  const options: Intl.DateTimeFormatOptions = {
    dateStyle: 'long',
    timeStyle: 'short',
    hourCycle: 'h23',
    timeZone,
  };
  return new Intl.DateTimeFormat(intlTagOf(locale), options).format(new Date(moment));
}

const MS_PER_DAY = 86_400_000;
const SOON = 1;

/** The number of calendar days between two moments, as the viewer's clock counts them. */
function calendarDaysBetween(from: Date, to: Date): number {
  const dayOf = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((dayOf(to) - dayOf(from)) / MS_PER_DAY);
}

/** How long ago a moment was, in days: "vandaag", "gisteren", "2 dagen geleden". */
export function formatDaysAgo(moment: string, locale: EnabledLocale, now = new Date()): string {
  const days = Math.max(0, calendarDaysBetween(new Date(moment), now));
  const numeric = days > SOON ? 'always' : 'auto';
  return new Intl.RelativeTimeFormat(intlTagOf(locale), { numeric }).format(-days, 'day');
}

export function formatNumber(
  value: number,
  locale: EnabledLocale,
  options?: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat(intlTagOf(locale), options).format(value);
}

/** Money in euros unless another ISO currency is given: "€ 100,00", "€100.00". */
export function formatCurrency(amount: number, locale: EnabledLocale, currency = 'EUR'): string {
  return formatNumber(amount, locale, { style: 'currency', currency });
}

/**
 * A list of names on one line: "a, b, c" (Dutch stays as it was), "أ، ب، ج" in Arabic.
 * Unlike formatList it adds no "and", so a Dutch screen reads as before the card.
 */
export function joinNames(items: string[], locale: EnabledLocale): string {
  return items.join(locale === 'ar' ? '، ' : ', ');
}

/** A list read aloud: "a, b en c", "a, b, and c", "أ وب وج". */
export function formatList(items: string[], locale: EnabledLocale): string {
  return new Intl.ListFormat(intlTagOf(locale), { style: 'long', type: 'conjunction' }).format(
    items,
  );
}
