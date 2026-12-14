// Date and time formatting for organizer and public screens.
//
// Timestamps are shown in the organization's time zone. Today every
// organization uses DEFAULT_ORGANIZATION_TIME_ZONE; every formatter takes an
// optional `timeZone` so the zone can become an organization setting later.
// Date-only values (YYYY-MM-DD) are calendar days, not instants: they are
// formatted from their parts and never through `new Date('YYYY-MM-DD')`,
// which parses as UTC midnight and shifts the day in western time zones.

import { isolateAsLeftToRight } from '@/lib/i18n/bidi';
import { type EnabledLocale, intlTagOf } from '@/lib/i18n/locale-registry';

export const DEFAULT_ORGANIZATION_TIME_ZONE = 'Europe/Amsterdam';

// Card #703: every formatter takes the reader's language as its last argument
// and writes Dutch when none is given, so untranslated callers do not change.
const DEFAULT_LOCALE: EnabledLocale = 'nl';
const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_INDEX_OFFSET = 1;

export type DateInput = string | Date | null | undefined;

interface DateOnlyParts {
  year: number;
  month: number;
  day: number;
}

export function parseDateOnly(value: DateInput): DateOnlyParts | null {
  const match = typeof value === 'string' ? DATE_ONLY_PATTERN.exec(value) : null;
  if (!match) {
    return null;
  }
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

function toValidDate(value: DateInput): Date | null {
  if (!value) {
    return null;
  }
  const parsed = typeof value === 'string' ? new Date(value) : value;
  return isNaN(parsed.getTime()) ? null : parsed;
}

function dateOnlyToUtcDate(parts: DateOnlyParts): Date {
  return new Date(Date.UTC(parts.year, parts.month - MONTH_INDEX_OFFSET, parts.day));
}

function pickPart(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): string {
  return parts.find((entry) => entry.type === type)?.value ?? '';
}

// Date-only values are rendered in UTC so the stored calendar day is kept.
interface FormatContext {
  timeZone: string;
  locale: EnabledLocale;
}

function formatWithOptions(
  value: DateInput,
  options: Intl.DateTimeFormatOptions,
  { timeZone, locale }: FormatContext,
): Intl.DateTimeFormatPart[] | null {
  const dateOnly = parseDateOnly(value);
  const instant = dateOnly ? dateOnlyToUtcDate(dateOnly) : toValidDate(value);
  if (!instant) {
    return null;
  }
  const effectiveZone = dateOnly ? 'UTC' : timeZone;
  return new Intl.DateTimeFormat(intlTagOf(locale), {
    ...options,
    timeZone: effectiveZone,
  }).formatToParts(instant);
}

const NUMERIC_DATE: Intl.DateTimeFormatOptions = {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
};

/**
 * dd-mm-yyyy, or '' when the value is empty or invalid. In Arabic the date is one left-to-right
 * run, so right-to-left text around it does not turn it into year-month-day.
 */
export function formatDateNumeric(
  value: DateInput,
  timeZone: string = DEFAULT_ORGANIZATION_TIME_ZONE,
  locale: EnabledLocale = DEFAULT_LOCALE,
): string {
  const parts = formatWithOptions(value, NUMERIC_DATE, { timeZone, locale });
  if (!parts) {
    return '';
  }
  const numeric = `${pickPart(parts, 'day')}-${pickPart(parts, 'month')}-${pickPart(parts, 'year')}`;
  return isolateAsLeftToRight(numeric, locale);
}

/** dd-mm-yyyy HH:mm in the organization's time zone, or '' when invalid. */
export function formatDateTimeNumeric(
  value: DateInput,
  timeZone: string = DEFAULT_ORGANIZATION_TIME_ZONE,
  locale: EnabledLocale = DEFAULT_LOCALE,
): string {
  const parts = formatWithOptions(
    value,
    { ...NUMERIC_DATE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
    { timeZone, locale },
  );
  if (!parts) {
    return '';
  }
  const date = `${pickPart(parts, 'day')}-${pickPart(parts, 'month')}-${pickPart(parts, 'year')}`;
  return isolateAsLeftToRight(
    `${date} ${pickPart(parts, 'hour')}:${pickPart(parts, 'minute')}`,
    locale,
  );
}

/** "3 augustus 2026", or '' when the value is empty or invalid. */
export function formatDateLong(
  value: DateInput,
  timeZone: string = DEFAULT_ORGANIZATION_TIME_ZONE,
  locale: EnabledLocale = DEFAULT_LOCALE,
): string {
  const parts = formatWithOptions(
    value,
    { day: 'numeric', month: 'long', year: 'numeric' },
    { timeZone, locale },
  );
  if (!parts) {
    return '';
  }
  return `${pickPart(parts, 'day')} ${pickPart(parts, 'month')} ${pickPart(parts, 'year')}`;
}

/** "za 14 nov" (short weekday, day, short month, lowercase, no dots), or '' when invalid. */
export function formatDateShortWeekday(
  value: DateInput,
  timeZone: string = DEFAULT_ORGANIZATION_TIME_ZONE,
  locale: EnabledLocale = DEFAULT_LOCALE,
): string {
  const parts = formatWithOptions(
    value,
    { weekday: 'short', day: 'numeric', month: 'short' },
    { timeZone, locale },
  );
  if (!parts) {
    return '';
  }
  const text = `${pickPart(parts, 'weekday')} ${pickPart(parts, 'day')} ${pickPart(parts, 'month')}`;
  return text.replaceAll('.', '').toLowerCase();
}
