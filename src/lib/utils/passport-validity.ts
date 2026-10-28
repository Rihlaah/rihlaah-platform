import { parseDateOnly } from './date-time';
import { formatDateDutch } from './date-utils';

export const PASSPORT_VALIDITY_MONTHS_AFTER_TRIP = 6;

const CALENDAR_DAY_ANCHOR_HOUR_UTC = 12;

// Date-only values are calendar days: anchor them at 12:00 UTC so the day
// survives any host or display time zone. Other inputs keep local midnight.
function toCalendarDay(value: string | Date): Date {
  const dateOnly = parseDateOnly(value);
  if (dateOnly) {
    return new Date(
      Date.UTC(dateOnly.year, dateOnly.month - 1, dateOnly.day, CALENDAR_DAY_ANCHOR_HOUR_UTC),
    );
  }
  const copy = typeof value === 'string' ? new Date(value) : new Date(value.getTime());
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function addMonthsKeepingZone(day: Date, months: number): Date {
  const result = new Date(day);
  const isAnchored = day.getUTCHours() === CALENDAR_DAY_ANCHOR_HOUR_UTC;
  if (isAnchored) {
    result.setUTCMonth(result.getUTCMonth() + months);
  } else {
    result.setMonth(result.getMonth() + months);
  }
  return result;
}

export function requiredPassportExpiryDate(tripEndDate: string | Date): Date {
  return addMonthsKeepingZone(toCalendarDay(tripEndDate), PASSPORT_VALIDITY_MONTHS_AFTER_TRIP);
}

export function isPassportValidForTrip(input: {
  passportExpiryDate: string | Date | null | undefined;
  tripEndDate: string | Date;
}): boolean {
  if (!input.passportExpiryDate) {
    return false;
  }
  const required = requiredPassportExpiryDate(input.tripEndDate);
  return toCalendarDay(input.passportExpiryDate) > required;
}

export interface TripDateRange {
  id: string;
  start_date: string;
  end_date: string;
}

export function findFutureTripsWithInsufficientPassport<T extends TripDateRange>(input: {
  trips: readonly T[];
  passportExpiryDate: string | Date | null | undefined;
  now?: Date;
}): T[] {
  const now = input.now ?? new Date();
  return input.trips
    .filter((trip) => new Date(trip.start_date) > now)
    .filter(
      (trip) =>
        !isPassportValidForTrip({
          passportExpiryDate: input.passportExpiryDate,
          tripEndDate: trip.end_date,
        }),
    )
    .sort(
      (tripA, tripB) => new Date(tripA.start_date).getTime() - new Date(tripB.start_date).getTime(),
    );
}

export { formatDateDutch as formatDutchDate };
