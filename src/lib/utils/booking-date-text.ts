// Dutch date texts on the public booking page and its timelines.
//
// Trip dates are calendar days ('YYYY-MM-DD'). They are written from their own
// year, month and day, never through a Date in the visitor's zone: a visitor
// west of UTC used to see every trip date one day early (card #681, bug 7).

import { formatDateNumeric } from './date-time';
import { formatDateOnly } from './time-zone/date-only';

const LONG_DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' };

/** "05-12-2026" for a trip date; the input text itself when it is not a date. */
export function formatBookingDateNumeric(dateString: string | null): string {
  if (!dateString) {
    return '';
  }
  return formatDateNumeric(dateString) || dateString;
}

function longDate(dateString: string): string {
  return formatDateOnly(dateString, LONG_DATE) || dateString;
}

/** "5 december 2026 t/m 19 december 2026". */
export function formatBookingDateRange(startDate: string, endDate: string): string {
  return `${longDate(startDate)} t/m ${longDate(endDate)}`;
}
