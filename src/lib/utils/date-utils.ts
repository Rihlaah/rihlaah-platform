import { formatCalendarDate } from '@/lib/i18n/format';

import { DUTCH_RESULT_LANGUAGE, type ResultLanguage } from './booking-result-language';
import {
  DEFAULT_ORGANIZATION_TIME_ZONE,
  formatDateLong,
  formatDateNumeric,
  parseDateOnly,
} from './date-time';

const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
const MS_PER_SECOND = 1000;
const MS_PER_DAY = MS_PER_SECOND * SECONDS_PER_MINUTE * MINUTES_PER_HOUR * HOURS_PER_DAY;

export function formatDateDutch(
  date: string | Date | undefined | null,
  timeZone: string = DEFAULT_ORGANIZATION_TIME_ZONE,
): string {
  return formatDateLong(date, timeZone);
}

/**
 * The one numeric Dutch date format for organizer screens: dd-mm-yyyy,
 * zero padded, 4-digit year. Date-only values (birth date, expiry date) keep
 * their calendar day; timestamps use the organization's calendar day.
 */
export function formatDateNumericDutch(
  date: string | Date | undefined | null,
  timeZone: string = DEFAULT_ORGANIZATION_TIME_ZONE,
): string {
  return formatDateNumeric(date, timeZone);
}

function parseToUtcMidnight(date: string | Date): Date | null {
  const dateOnly = parseDateOnly(date);
  if (dateOnly) {
    return new Date(Date.UTC(dateOnly.year, dateOnly.month - 1, dateOnly.day));
  }
  const parsed = typeof date === 'string' ? new Date(date) : date;
  if (isNaN(parsed.getTime())) {
    return null;
  }
  return new Date(Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()));
}

export function calculateNights(
  checkInDate: string | Date | undefined,
  checkOutDate: string | Date | undefined,
): number {
  if (!checkInDate || !checkOutDate) {
    return 0;
  }

  try {
    const checkInUtc = parseToUtcMidnight(checkInDate);
    const checkOutUtc = parseToUtcMidnight(checkOutDate);
    if (!checkInUtc || !checkOutUtc) {
      return 0;
    }
    const diffMs = checkOutUtc.getTime() - checkInUtc.getTime();
    return Math.max(0, Math.round(diffMs / MS_PER_DAY));
  } catch {
    return 0;
  }
}

export function calculateDaysAndNights(
  startDate: string | Date | undefined,
  endDate: string | Date | undefined,
): { dagen: string; nachten: string } {
  if (!startDate || !endDate) {
    return { dagen: '', nachten: '' };
  }

  try {
    const startUtc = parseToUtcMidnight(startDate);
    const endUtc = parseToUtcMidnight(endDate);
    if (!startUtc || !endUtc) {
      return { dagen: '', nachten: '' };
    }

    const diffMs = endUtc.getTime() - startUtc.getTime();
    const dagen = Math.round(diffMs / MS_PER_DAY) + 1;
    const nachten = Math.max(0, dagen - 1);
    return { dagen: String(dagen), nachten: String(nachten) };
  } catch {
    return { dagen: '', nachten: '' };
  }
}

// "3 augustus 2026 t/m 11 augustus 2026" (Dutch), "3 August 2026 to 11 August
// 2026" (English) for the success and cancel pages' booking overview.
function formatDate(dateString: string | null, language: ResultLanguage): string {
  return dateString ? formatCalendarDate(dateString, language.locale) : '';
}

export function buildDateRange(
  startDate: string | null,
  endDate: string | null,
  language: ResultLanguage = DUTCH_RESULT_LANGUAGE,
): string {
  const start = formatDate(startDate, language);
  const end = formatDate(endDate, language);

  if (start && end) {
    return language.translate('booking.hero.dateRange', { start, end });
  }
  return start || end || language.translate('booking.summary.dateUnavailable');
}
