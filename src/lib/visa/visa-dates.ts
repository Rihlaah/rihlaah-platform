/**
 * Pure, timezone-safe date helpers for the visa board. Date-only strings
 * (`YYYY-MM-DD`) are parsed by their parts so they never shift a day;
 * full timestamps are read in the viewer's local time.
 */

import { isolateAsLeftToRight } from '@/lib/i18n/bidi';
import { type EnabledLocale, intlTagOf } from '@/lib/i18n/locale-registry';

import { DUTCH_VISA_TEXT, formatDayCount, type VisaText } from './visa-text';

interface CalendarDate {
  year: number;
  month: number;
  day: number;
}

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MILLISECONDS_PER_DAY = 86_400_000;
const DATE_PART_WIDTH = 2;
const YEAR_PART_WIDTH = 4;
const VISA_TIME_ZONE = 'Europe/Amsterdam';
const LEAP_MONTH = 2;
const LEAP_DAY = 29;

export const URGENCY_WINDOW_DAYS = 14;

const DUTCH_MONTH_NAMES = [
  'januari',
  'februari',
  'maart',
  'april',
  'mei',
  'juni',
  'juli',
  'augustus',
  'september',
  'oktober',
  'november',
  'december',
] as const;

function fromLocalDate(date: Date): CalendarDate | null {
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };
}

function parseCalendarDate(iso: string | null | undefined): CalendarDate | null {
  if (!iso) {
    return null;
  }
  const match = DATE_ONLY_PATTERN.exec(iso);
  if (match) {
    return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
  }
  return fromLocalDate(new Date(iso));
}

function toEpochDay(date: CalendarDate): number {
  return Date.UTC(date.year, date.month - 1, date.day) / MILLISECONDS_PER_DAY;
}

function padPart(value: number, width: number): string {
  return String(value).padStart(width, '0');
}

function toIsoDate(date: Date): string {
  const parts = fromLocalDate(date) as CalendarDate;
  return `${padPart(parts.year, YEAR_PART_WIDTH)}-${padPart(parts.month, DATE_PART_WIDTH)}-${padPart(parts.day, DATE_PART_WIDTH)}`;
}

function formatCalendarDate(date: CalendarDate): string {
  return `${padPart(date.year, YEAR_PART_WIDTH)}-${padPart(date.month, DATE_PART_WIDTH)}-${padPart(date.day, DATE_PART_WIDTH)}`;
}

/** Today's calendar date (`YYYY-MM-DD`) in Europe/Amsterdam, whatever the viewer's time zone. */
export function getAmsterdamToday(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: VISA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const partOf = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return formatCalendarDate({ year: partOf('year'), month: partOf('month'), day: partOf('day') });
}

/** Same calendar day one year later; 29 February becomes 28 February (never 1 March). */
export function addOneYear(iso: string): string {
  const date = parseCalendarDate(iso);
  if (!date) {
    return '';
  }
  const isLeapDay = date.month === LEAP_MONTH && date.day === LEAP_DAY;
  return formatCalendarDate({
    year: date.year + 1,
    month: date.month,
    day: isLeapDay ? LEAP_DAY - 1 : date.day,
  });
}

/** Default visa expiry (Saudi visas last one year): today in Amsterdam plus one year. */
export function getDefaultVisaExpiryDate(now: Date = new Date()): string {
  return addOneYear(getAmsterdamToday(now));
}

/**
 * `DD-MM-JJJJ`, zero-padded; `''` for empty or invalid input. In Arabic the date is one
 * left-to-right run, so it does not read year first inside an Arabic sentence.
 */
export function formatDateNl(iso: string | null | undefined, locale: EnabledLocale = 'nl'): string {
  const date = parseCalendarDate(iso);
  if (!date) {
    return '';
  }
  const text = `${padPart(date.day, DATE_PART_WIDTH)}-${padPart(date.month, DATE_PART_WIDTH)}-${padPart(date.year, YEAR_PART_WIDTH)}`;
  return isolateAsLeftToRight(text, locale);
}

/** e.g. "maart 2026" ("March 2026", "مارس 2026"); `''` for empty or invalid input. */
export function formatMonthYearNl(
  iso: string | null | undefined,
  locale: EnabledLocale = 'nl',
): string {
  const date = parseCalendarDate(iso);
  if (!date) {
    return '';
  }
  if (locale !== 'nl') {
    const moment = new Date(Date.UTC(date.year, date.month - 1, 1));
    const options = { month: 'long', year: 'numeric', timeZone: 'UTC' } as const;
    return new Intl.DateTimeFormat(intlTagOf(locale), options).format(moment);
  }
  return `${DUTCH_MONTH_NAMES[date.month - 1]} ${date.year}`;
}

/** Local midnight of `now`. */
export function startOfToday(now: Date = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/** Calendar days from `fromIso` to `toIso` (to − from); NaN when either is invalid. */
export function daysBetweenDates(fromIso: string, toIso: string): number {
  const from = parseCalendarDate(fromIso);
  const to = parseCalendarDate(toIso);
  if (!from || !to) {
    return Number.NaN;
  }
  return Math.round(toEpochDay(to) - toEpochDay(from));
}

/** Calendar days from `today` until `dateIso` (negative when in the past). */
export function daysUntil(dateIso: string, today: Date = startOfToday()): number {
  return daysBetweenDates(toIsoDate(today), dateIso);
}

/** True when the visa expired before `today` (a visa expiring today is still valid). */
export function isVisaExpired(expiryIso: string, today: Date = startOfToday()): boolean {
  return daysUntil(expiryIso, today) < 0;
}

/** Calendar days since `timestampIso`, never below 0 (0 for invalid input). */
export function daysSince(timestampIso: string, today: Date = startOfToday()): number {
  const days = daysBetweenDates(timestampIso, toIsoDate(today));
  return Number.isFinite(days) ? Math.max(0, days) : 0;
}

/** True when the trip departs in 1..URGENCY_WINDOW_DAYS days. */
export function isWithinUrgencyWindow(startDateIso: string, today: Date = startOfToday()): boolean {
  const days = daysUntil(startDateIso, today);
  return days > 0 && days <= URGENCY_WINDOW_DAYS;
}

/** "vertrekt vandaag" / "vertrekt over 1 dag" / "vertrekt over N dagen". */
export function formatDaysUntilDeparture(days: number, text: VisaText = DUTCH_VISA_TEXT): string {
  return days === 0
    ? text.translate('departsToday')
    : text.translate('departsIn', { days: formatDayCount(days, text) });
}

/** "Aangevraagd sinds 0 dagen" / "… 1 dag" / "… N dagen". */
export function formatDaysSinceRequested(days: number, text: VisaText = DUTCH_VISA_TEXT): string {
  return text.translate('requestedSince', { days: formatDayCount(days, text) });
}
