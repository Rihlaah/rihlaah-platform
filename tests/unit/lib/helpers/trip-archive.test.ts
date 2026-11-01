import { describe, expect, it } from 'vitest';

import {
  isTripArchived,
  isTripEndDateInPast,
  todayInTimeZone,
  withEffectiveTripStatus,
} from '@/lib/helpers/trip-archive';

// 2026-10-27 23:30 UTC is already 2026-10-28 in Amsterdam (UTC+1 in winter).
const LATE_EVENING_UTC = new Date('2026-10-27T23:30:00Z');

describe('todayInTimeZone', () => {
  it('returns the Amsterdam calendar date, not the UTC one', () => {
    expect(todayInTimeZone(LATE_EVENING_UTC)).toBe('2026-10-28');
  });
});

describe('isTripArchived', () => {
  it('is true when the stored status is archived', () => {
    expect(isTripArchived({ status: 'archived', end_date: '2099-01-01' }, LATE_EVENING_UTC)).toBe(
      true,
    );
  });

  it('is true when the end date lies before today in Amsterdam', () => {
    expect(isTripArchived({ status: 'planned', end_date: '2026-10-27' }, LATE_EVENING_UTC)).toBe(
      true,
    );
  });

  it('is false on the last day of the trip', () => {
    expect(isTripArchived({ status: 'on_trip', end_date: '2026-10-28' }, LATE_EVENING_UTC)).toBe(
      false,
    );
  });

  it('accepts a timestamp end date', () => {
    expect(
      isTripArchived(
        { status: 'planned', end_date: '2026-10-20T00:00:00+00:00' },
        LATE_EVENING_UTC,
      ),
    ).toBe(true);
  });

  it('is false without a trip or an end date', () => {
    expect(isTripArchived(null)).toBe(false);
    expect(isTripArchived({ status: 'planned', end_date: null })).toBe(false);
  });
});

describe('withEffectiveTripStatus', () => {
  it('marks a trip past its end date as archived', () => {
    const trip = { id: 't1', status: 'planned', end_date: '2026-01-01' };
    expect(withEffectiveTripStatus(trip, LATE_EVENING_UTC).status).toBe('archived');
  });

  it('leaves a running trip untouched', () => {
    const trip = { id: 't1', status: 'on_trip', end_date: '2026-12-01' };
    expect(withEffectiveTripStatus(trip, LATE_EVENING_UTC)).toBe(trip);
  });
});

// Card #562: a trip that would be archived on creation is refused.
describe('isTripEndDateInPast', () => {
  it('is true for an end date before today in Amsterdam', () => {
    expect(isTripEndDateInPast('2026-10-27', LATE_EVENING_UTC)).toBe(true);
  });

  it('is false for today and later', () => {
    expect(isTripEndDateInPast('2026-10-28', LATE_EVENING_UTC)).toBe(false);
    expect(isTripEndDateInPast('2099-01-01', LATE_EVENING_UTC)).toBe(false);
  });

  it('is false without an end date', () => {
    expect(isTripEndDateInPast('', LATE_EVENING_UTC)).toBe(false);
  });
});
