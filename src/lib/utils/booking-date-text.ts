// Date texts on the public booking page and its timelines. Dutch unless a
// language is given (card #703).
//
// Trip dates are calendar days ('YYYY-MM-DD'). They are written from their own
// year, month and day, never through a Date in the visitor's zone: a visitor
// west of UTC used to see every trip date one day early (card #681, bug 7).

import { dutchText } from '@/lib/i18n/dutch-text';
import { formatCalendarDate } from '@/lib/i18n/format';
import { type EnabledLocale } from '@/lib/i18n/locale-registry';

import { formatDateOnly } from './time-zone/date-only';

import type { Translate } from '@/lib/i18n/translate';

const DEFAULT_LOCALE: EnabledLocale = 'nl';
const dutchRangeText = dutchText('public.booking.hero');

const LONG_DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' };

/** "05-12-2026" (nl), "05/12/2026" (en, ar) for a trip date; the input text itself when it is not a date. */
export function formatBookingDateNumeric(
  dateString: string | null,
  locale: EnabledLocale = DEFAULT_LOCALE,
): string {
  if (!dateString) {
    return '';
  }
  return formatCalendarDate(dateString, locale, 'numeric');
}

function longDate(dateString: string, locale: EnabledLocale): string {
  return formatDateOnly(dateString, LONG_DATE, locale) || dateString;
}

export interface BookingDateRangeLanguage {
  locale?: EnabledLocale;
  translate?: Translate;
}

/**
 * "5 december 2026 t/m 19 december 2026". The word between the dates comes
 * from `public.booking.hero.dateRange`; pass that namespace's translator with
 * the language, or get Dutch.
 */
export function formatBookingDateRange(
  startDate: string,
  endDate: string,
  { locale = DEFAULT_LOCALE, translate = dutchRangeText }: BookingDateRangeLanguage = {},
): string {
  return translate('dateRange', {
    start: longDate(startDate, locale),
    end: longDate(endDate, locale),
  });
}
