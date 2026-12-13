// Date-only values (YYYY-MM-DD) are calendar days, not instants (contract D6).
// They are never converted: all arithmetic and formatting happens on UTC
// midnight, so the day is the same in every browser and server zone. Never
// use `new Date('YYYY-MM-DD')` + a local-zone formatter for these values.

import { intlTagOf } from '@/lib/i18n/locale-registry';

import { MS_PER_DAY, MS_PER_HOUR } from './time-constants';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';

const DEFAULT_LOCALE: EnabledLocale = 'nl';

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_INDEX_OFFSET = 1;
const DATE_DIGITS = 2;
const YEAR_DIGITS = 4;
const NOON_HOUR = 12;

function toDateOnlyString(utcMs: number): string {
  const date = new Date(utcMs);
  const year = String(date.getUTCFullYear()).padStart(YEAR_DIGITS, '0');
  const month = String(date.getUTCMonth() + MONTH_INDEX_OFFSET).padStart(DATE_DIGITS, '0');
  const day = String(date.getUTCDate()).padStart(DATE_DIGITS, '0');
  return `${year}-${month}-${day}`;
}

/** UTC midnight of a real calendar day, or null for anything else (also 2026-02-30). */
export function dateOnlyToUtcMs(value: string | null | undefined): number | null {
  const match = typeof value === 'string' ? DATE_ONLY_PATTERN.exec(value) : null;
  if (!match) {
    return null;
  }
  const utcMs = Date.UTC(Number(match[1]), Number(match[2]) - MONTH_INDEX_OFFSET, Number(match[3]));
  return toDateOnlyString(utcMs) === value ? utcMs : null;
}

/** 12:00 UTC on a calendar day: a stable instant to read a zone's offset "on that date". */
export function dateOnlyToNoonUtc(value: string | null | undefined): Date | null {
  const utcMs = dateOnlyToUtcMs(value);
  return utcMs === null ? null : new Date(utcMs + NOON_HOUR * MS_PER_HOUR);
}

/** The day `days` after (or before, when negative) a date-only value. */
export function addDaysToDateOnly(value: string | null | undefined, days: number): string | null {
  const utcMs = dateOnlyToUtcMs(value);
  return utcMs === null ? null : toDateOnlyString(utcMs + days * MS_PER_DAY);
}

/** Calendar days from `from` to `to` (negative when `to` is earlier). */
export function diffDateOnlyDays(
  from: string | null | undefined,
  to: string | null | undefined,
): number | null {
  const fromMs = dateOnlyToUtcMs(from);
  const toMs = dateOnlyToUtcMs(to);
  return fromMs === null || toMs === null ? null : Math.round((toMs - fromMs) / MS_PER_DAY);
}

/** Text of a calendar day with the given Intl options (Dutch by default); '' for unusable input. */
export function formatDateOnly(
  value: string | null | undefined,
  options: Intl.DateTimeFormatOptions,
  locale: EnabledLocale = DEFAULT_LOCALE,
): string {
  const utcMs = dateOnlyToUtcMs(value);
  if (utcMs === null) {
    return '';
  }
  return new Intl.DateTimeFormat(intlTagOf(locale), { ...options, timeZone: 'UTC' }).format(utcMs);
}
