import { afterEach, describe, expect, it, vi } from 'vitest';

const TRIP_ID = '00000000-0000-0000-0000-00000000aaaa';
const OTHER_TRIP_ID = '00000000-0000-0000-0000-00000000bbbb';

interface GroupPilgrimRow {
  pilgrim_id: string;
  trip_id: string;
  group: { id: string; group_name: string; trip_id: string } | null;
}

// Minimal PostgREST-style chain: every filter narrows the rows and the
// object stays awaitable, so the test proves which filters the service
// applies rather than replaying a canned answer.
function makeFilterChain(rows: Record<string, unknown>[]) {
  const chain = {
    rows,
    eq(column: string, value: unknown) {
      return makeFilterChain(rows.filter((row) => row[column] === value));
    },
    in(column: string, values: unknown[]) {
      return makeFilterChain(rows.filter((row) => values.includes(row[column])));
    },
    order() {
      return chain;
    },
    single: async () => ({ data: rows[0] ?? null, error: null }),
    then(resolve: (result: { data: Record<string, unknown>[]; error: null }) => unknown) {
      return Promise.resolve({ data: rows, error: null }).then(resolve);
    },
  };
  return chain;
}

function mockDashboardTables(
  groupPilgrims: GroupPilgrimRow[],
  extraTables: Record<string, Record<string, unknown>[]> = {},
  tripPilgrims?: Record<string, unknown>[],
) {
  const tables: Record<string, Record<string, unknown>[]> = {
    trips: [{ id: TRIP_ID, trip_name: 'Umrah test' }],
    trip_flights: [],
    trip_accommodations: [],
    trip_transport: [],
    trip_pilgrims: tripPilgrims ?? [
      { trip_id: TRIP_ID, pilgrim: { id: 'p-bed' }, room_type_booked: '2-persoons' },
      { trip_id: TRIP_ID, pilgrim: { id: 'p-no-bed' }, room_type_booked: null },
    ],
    group_pilgrims: groupPilgrims as unknown as Record<string, unknown>[],
    ...extraTables,
  };
  vi.doMock('@/lib/supabase/admin', () => ({
    getSupabaseAdmin: vi.fn(() => ({
      from: (table: string) => ({ select: () => makeFilterChain(tables[table] ?? []) }),
    })),
  }));
  vi.doMock('@/lib/repositories/group-repository', () => ({
    groupService: { getSummariesByTripId: vi.fn(async () => []) },
  }));
}

afterEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});

describe('getTripDashboardData pilgrim groups', () => {
  // Trello #243: a pilgrim re-used across trips (matched on complete-profile)
  // carried its group from another trip onto a trip without any groups.
  it('ignores group memberships the pilgrim holds on another trip', async () => {
    mockDashboardTables([
      {
        pilgrim_id: 'p-no-bed',
        trip_id: OTHER_TRIP_ID,
        group: { id: 'g-other', group_name: 'Groep 1', trip_id: OTHER_TRIP_ID },
      },
    ]);
    const { getTripDashboardData } = await import('@/lib/services/trip/trip-dashboard-service');

    const trip = await getTripDashboardData(TRIP_ID);

    expect(trip.pilgrims?.map((pilgrim) => pilgrim.group_name)).toEqual([null, null]);
  });

  it('drops a link row whose group belongs to another trip', async () => {
    mockDashboardTables([
      {
        pilgrim_id: 'p-no-bed',
        trip_id: TRIP_ID,
        group: { id: 'g-other', group_name: 'Groep 2', trip_id: OTHER_TRIP_ID },
      },
    ]);
    const { getTripDashboardData } = await import('@/lib/services/trip/trip-dashboard-service');

    const trip = await getTripDashboardData(TRIP_ID);

    expect(trip.pilgrims?.map((pilgrim) => pilgrim.group_name)).toEqual([null, null]);
  });

  it('keeps the group the pilgrim belongs to on this trip', async () => {
    mockDashboardTables([
      {
        pilgrim_id: 'p-bed',
        trip_id: OTHER_TRIP_ID,
        group: { id: 'g-other', group_name: 'Groep 2', trip_id: OTHER_TRIP_ID },
      },
      {
        pilgrim_id: 'p-bed',
        trip_id: TRIP_ID,
        group: { id: 'g-this', group_name: 'Groep 1', trip_id: TRIP_ID },
      },
    ]);
    const { getTripDashboardData } = await import('@/lib/services/trip/trip-dashboard-service');

    const trip = await getTripDashboardData(TRIP_ID);

    expect(trip.pilgrims?.map((pilgrim) => pilgrim.group_name)).toEqual(['Groep 1', null]);
  });
});

describe('getTripDashboardData booking link', () => {
  // Card #636: the trip page needs the booking behind a pilgrim to block removal.
  it('carries booking_pilgrim_id, booking number and booking id; unbooked stay null', async () => {
    mockDashboardTables(
      [],
      {
        booking_pilgrims: [
          { id: 'bp-1', booking_id: 'booking-1', booking: { booking_number: 'RIH-1001' } },
        ],
      },
      [
        { trip_id: TRIP_ID, pilgrim: { id: 'p-booked' }, booking_pilgrim_id: 'bp-1' },
        { trip_id: TRIP_ID, pilgrim: { id: 'p-free' }, booking_pilgrim_id: null },
        { trip_id: TRIP_ID, pilgrim: { id: 'p-old-backend' } },
      ],
    );
    const { getTripDashboardData } = await import('@/lib/services/trip/trip-dashboard-service');

    const trip = await getTripDashboardData(TRIP_ID);

    expect(
      trip.pilgrims?.map((p) => [p.booking_pilgrim_id, p.booking_number, p.booking_id]),
    ).toEqual([
      ['bp-1', 'RIH-1001', 'booking-1'],
      [null, null, null],
      [null, null, null],
    ]);
  });
});

// Load gate: a trip with 700 pilgrims put every pilgrim id into the URL of
// the group_pilgrims query (about 27k characters), PostgREST answered 400 and
// the dashboard returned 500. The query already filters on trip_id.
describe('getTripDashboardData on a large trip', () => {
  const PILGRIM_COUNT = 700;

  function mockLargeTrip() {
    const recordedQueries: { table: string; urlQuery: string }[] = [];
    const pilgrimRows = Array.from({ length: PILGRIM_COUNT }, (_, index) => ({
      trip_id: TRIP_ID,
      pilgrim: { id: `00000000-0000-0000-0000-${String(index).padStart(12, '0')}` },
    }));
    const tables: Record<string, Record<string, unknown>[]> = {
      trips: [{ id: TRIP_ID }],
      trip_flights: [],
      trip_accommodations: [],
      trip_transport: [],
      trip_pilgrims: pilgrimRows,
      group_pilgrims: [],
    };
    vi.doMock('@/lib/supabase/admin', () => ({
      getSupabaseAdmin: vi.fn(() => ({
        from: (table: string) => {
          const record = { table, urlQuery: '' };
          recordedQueries.push(record);
          const recordingChain = (rows: Record<string, unknown>[]) => {
            const chain = makeFilterChain(rows);
            return {
              ...chain,
              eq: (column: string, value: unknown) => {
                record.urlQuery += `&${column}=eq.${value}`;
                return recordingChain(rows.filter((row) => row[column] === value));
              },
              in: (column: string, values: unknown[]) => {
                record.urlQuery += `&${column}=in.(${values.join(',')})`;
                return recordingChain(rows.filter((row) => values.includes(row[column])));
              },
            };
          };
          return { select: () => recordingChain(tables[table] ?? []) };
        },
      })),
    }));
    vi.doMock('@/lib/repositories/group-repository', () => ({
      groupService: { getSummariesByTripId: vi.fn(async () => []) },
    }));
    return recordedQueries;
  }

  it('sends no pilgrim id list to the group_pilgrims query', async () => {
    const recordedQueries = mockLargeTrip();
    const { getTripDashboardData } = await import('@/lib/services/trip/trip-dashboard-service');

    const trip = await getTripDashboardData(TRIP_ID);

    const groupQueries = recordedQueries.filter((query) => query.table === 'group_pilgrims');
    expect(trip.pilgrims).toHaveLength(PILGRIM_COUNT);
    expect(groupQueries).toHaveLength(1);
    expect(groupQueries[0].urlQuery).not.toContain('pilgrim_id=in.');
    expect(Math.max(...recordedQueries.map((query) => query.urlQuery.length))).toBeLessThan(200);
  });
});
