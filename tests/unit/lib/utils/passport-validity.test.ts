import { describe, expect, it } from 'vitest';

import {
  findFutureTripsWithInsufficientPassport,
  formatDutchDate,
  isPassportValidForTrip,
  requiredPassportExpiryDate,
  type TripDateRange,
} from '@/lib/utils/passport-validity';

// Local-calendar YYYY-MM-DD, so assertions read as dates instead of as
// zero-indexed month numbers.
function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

describe('requiredPassportExpiryDate', () => {
  it('adds 6 calendar months to the trip end date', () => {
    const required = requiredPassportExpiryDate('2026-06-10');
    expect(toIsoDate(required)).toBe('2026-12-10');
  });

  it('handles month-length overflow (31 August)', () => {
    const required = requiredPassportExpiryDate('2026-08-31');
    // Feb 2027 has 28 days, so setMonth overflows into March 3rd — this
    // mirrors the existing inline implementations' behavior exactly.
    expect(toIsoDate(required)).toBe('2027-03-03');
  });

  it('accepts a Date instance without mutating it', () => {
    const tripEnd = new Date('2026-06-10T00:00:00');
    const required = requiredPassportExpiryDate(tripEnd);
    expect(toIsoDate(tripEnd)).toBe('2026-06-10'); // untouched
    expect(toIsoDate(required)).toBe('2026-12-10');
  });
});

describe('isPassportValidForTrip', () => {
  it('is false when the expiry is exactly on the required date', () => {
    expect(
      isPassportValidForTrip({
        passportExpiryDate: '2026-12-10',
        tripEndDate: '2026-06-10',
      }),
    ).toBe(false);
  });

  it('is true when the expiry is one day after the required date', () => {
    expect(
      isPassportValidForTrip({
        passportExpiryDate: '2026-12-11',
        tripEndDate: '2026-06-10',
      }),
    ).toBe(true);
  });

  it('is false when the expiry is one day before the required date', () => {
    expect(
      isPassportValidForTrip({
        passportExpiryDate: '2026-12-09',
        tripEndDate: '2026-06-10',
      }),
    ).toBe(false);
  });

  it('is false when the expiry is missing', () => {
    expect(
      isPassportValidForTrip({
        passportExpiryDate: null,
        tripEndDate: '2026-06-10',
      }),
    ).toBe(false);
    expect(
      isPassportValidForTrip({
        passportExpiryDate: undefined,
        tripEndDate: '2026-06-10',
      }),
    ).toBe(false);
  });
});

describe('findFutureTripsWithInsufficientPassport', () => {
  const now = new Date('2026-01-01T00:00:00Z');

  const trips: TripDateRange[] = [
    { id: 'past', start_date: '2025-06-01', end_date: '2025-06-10' },
    { id: 'future-late', start_date: '2026-08-01', end_date: '2026-08-10' },
    { id: 'future-early-insufficient', start_date: '2026-03-01', end_date: '2026-03-10' },
    { id: 'future-valid', start_date: '2026-02-01', end_date: '2025-08-01' },
  ];

  it('excludes past trips and trips with a sufficiently valid passport, sorted ascending', () => {
    const result = findFutureTripsWithInsufficientPassport({
      trips,
      passportExpiryDate: '2026-09-01',
      now,
    });

    expect(result.map((trip) => trip.id)).toEqual(['future-early-insufficient', 'future-late']);
  });

  it('treats a missing passport expiry as insufficient for every future trip', () => {
    const result = findFutureTripsWithInsufficientPassport({
      trips,
      passportExpiryDate: null,
      now,
    });

    expect(result.map((trip) => trip.id)).toEqual([
      'future-valid',
      'future-early-insufficient',
      'future-late',
    ]);
  });

  it('defaults now to the current date when not provided', () => {
    const farFutureTrips: TripDateRange[] = [
      { id: 'far-future', start_date: '2099-01-01', end_date: '2099-01-10' },
    ];
    const result = findFutureTripsWithInsufficientPassport({
      trips: farFutureTrips,
      passportExpiryDate: null,
    });

    expect(result.map((trip) => trip.id)).toEqual(['far-future']);
  });
});

describe('formatDutchDate', () => {
  it('formats a date using long Dutch month names', () => {
    expect(formatDutchDate(new Date('2026-01-15T12:00:00Z'))).toBe('15 januari 2026');
  });
});
