import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { countNonArchivedTrips } from '@/lib/helpers/trip-utils';

// countNonArchivedTrips() backs the "Maximum aantal reizen bereikt" trip-limit
// check (card #264): archived trips must never count toward an org's active-
// trip limit, even though the persisted `trips.status` column only gets
// recalculated when a trip's dates are edited (so it can lag behind once a
// trip's end date simply passes).

const FIXED_NOW = new Date('2026-06-06T12:00:00Z');
const ACTIVE_TRIP_COUNT = 3;
const ARCHIVED_TRIP_START_OFFSET_DAYS = -20;
const ARCHIVED_TRIP_END_OFFSET_DAYS = -10;
const UPCOMING_TRIP_START_OFFSET_DAYS = 5;
const UPCOMING_TRIP_END_OFFSET_DAYS = 10;

function daysFromNow(days: number): string {
  const date = new Date(FIXED_NOW);
  date.setDate(date.getDate() + days);
  return date.toISOString().split('T')[0];
}

// 'on_trip': started yesterday, ends tomorrow.
function activeTrip() {
  return { start_date: daysFromNow(-1), end_date: daysFromNow(1) };
}

// 'planned': starts in the future.
function upcomingTrip() {
  return {
    start_date: daysFromNow(UPCOMING_TRIP_START_OFFSET_DAYS),
    end_date: daysFromNow(UPCOMING_TRIP_END_OFFSET_DAYS),
  };
}

// 'archived': ended in the past.
function archivedTrip() {
  return {
    start_date: daysFromNow(ARCHIVED_TRIP_START_OFFSET_DAYS),
    end_date: daysFromNow(ARCHIVED_TRIP_END_OFFSET_DAYS),
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FIXED_NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('countNonArchivedTrips', () => {
  it('excludes archived trips: 1 active + 2 archived counts as 1', () => {
    expect(countNonArchivedTrips([activeTrip(), archivedTrip(), archivedTrip()])).toBe(1);
  });

  it('counts every active trip: 3 active counts as 3', () => {
    expect(countNonArchivedTrips([activeTrip(), activeTrip(), activeTrip()])).toBe(
      ACTIVE_TRIP_COUNT,
    );
  });

  it('excludes archived trips: 2 active + 1 archived counts as 2', () => {
    expect(countNonArchivedTrips([activeTrip(), activeTrip(), archivedTrip()])).toBe(2);
  });

  it('excludes archived trips: 3 active + 1 archived counts as 3', () => {
    expect(countNonArchivedTrips([activeTrip(), activeTrip(), activeTrip(), archivedTrip()])).toBe(
      ACTIVE_TRIP_COUNT,
    );
  });

  it('counts planned (upcoming) trips as active', () => {
    expect(countNonArchivedTrips([upcomingTrip(), archivedTrip()])).toBe(1);
  });

  it('returns 0 for an empty list', () => {
    expect(countNonArchivedTrips([])).toBe(0);
  });
});
