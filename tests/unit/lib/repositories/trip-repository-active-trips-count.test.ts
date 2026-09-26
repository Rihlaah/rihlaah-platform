import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// tripService.getActiveTripsCount() backs the client-side pre-check on the
// "Reizen" list page that shows the "Maximum aantal reizen bereikt" modal
// (card #264). It must count trips by date-derived status (via
// countNonArchivedTrips), not by the persisted `trips.status` column, which
// only gets recalculated when a trip's start/end dates are edited and so can
// still read 'planned'/'on_trip' long after a trip's end date has passed.

const ORG_ID = '00000000-0000-0000-0000-0000000000aa';
const FIXED_NOW = new Date('2026-06-06T12:00:00Z');
const ACTIVE_TRIP_COUNT = 3;
const ARCHIVED_TRIP_START_OFFSET_DAYS = -20;
const ARCHIVED_TRIP_END_OFFSET_DAYS = -10;

type Row = { start_date: string; end_date: string };

let organizationTrips: Row[] = [];
const eqCalls: { column: string; value: unknown }[] = [];

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    from: (_table: string) => ({
      select: (_columns: string) => ({
        eq: (column: string, value: unknown) => {
          eqCalls.push({ column, value });
          return Promise.resolve({ data: organizationTrips, error: null });
        },
      }),
    }),
  },
}));

function daysFromNow(days: number): string {
  const date = new Date(FIXED_NOW);
  date.setDate(date.getDate() + days);
  return date.toISOString().split('T')[0];
}

function activeTrip(): Row {
  return { start_date: daysFromNow(-1), end_date: daysFromNow(1) };
}

function archivedTrip(): Row {
  return {
    start_date: daysFromNow(ARCHIVED_TRIP_START_OFFSET_DAYS),
    end_date: daysFromNow(ARCHIVED_TRIP_END_OFFSET_DAYS),
  };
}

beforeEach(() => {
  organizationTrips = [];
  eqCalls.length = 0;
  vi.useFakeTimers();
  vi.setSystemTime(FIXED_NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

async function importRepository() {
  return import('@/lib/repositories/trip-repository');
}

describe('tripService.getActiveTripsCount', () => {
  it('excludes archived trips: 1 active + 2 archived counts as 1', async () => {
    organizationTrips = [activeTrip(), archivedTrip(), archivedTrip()];
    const { tripService } = await importRepository();

    await expect(tripService.getActiveTripsCount(ORG_ID)).resolves.toBe(1);
  });

  it('counts 3 active trips as 3', async () => {
    organizationTrips = [activeTrip(), activeTrip(), activeTrip()];
    const { tripService } = await importRepository();

    await expect(tripService.getActiveTripsCount(ORG_ID)).resolves.toBe(ACTIVE_TRIP_COUNT);
  });

  it('scopes the query to the given organization', async () => {
    organizationTrips = [activeTrip()];
    const { tripService } = await importRepository();

    await tripService.getActiveTripsCount(ORG_ID);

    expect(eqCalls).toContainEqual({ column: 'organization_id', value: ORG_ID });
  });
});
