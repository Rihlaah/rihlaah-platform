import { formatDateDutch } from './date-utils';

export const PASSPORT_VALIDITY_MONTHS_AFTER_TRIP = 6;

function toDate(value: string | Date): Date {
  return typeof value === 'string' ? new Date(value) : new Date(value.getTime());
}

export function requiredPassportExpiryDate(tripEndDate: string | Date): Date {
  const tripEnd = toDate(tripEndDate);
  tripEnd.setHours(0, 0, 0, 0);
  const required = new Date(tripEnd);
  required.setMonth(required.getMonth() + PASSPORT_VALIDITY_MONTHS_AFTER_TRIP);
  return required;
}

export function isPassportValidForTrip(input: {
  passportExpiryDate: string | Date | null | undefined;
  tripEndDate: string | Date;
}): boolean {
  if (!input.passportExpiryDate) {
    return false;
  }
  const required = requiredPassportExpiryDate(input.tripEndDate);
  const expiry = toDate(input.passportExpiryDate);
  expiry.setHours(0, 0, 0, 0);
  return expiry > required;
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
