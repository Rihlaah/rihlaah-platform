import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = Record<string, unknown>;

// Inside the checker's 14-day window.
const DAYS_UNTIL_DEPARTURE = 5;

const tables: Record<string, Row[]> = { trips: [], groups: [], org_alerts: [] };
const rpcMock = vi.fn(async (_procedure: string, _args: Row) => ({
  data: 'alert-new',
  error: null,
}));

function daysFromToday(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().split('T')[0];
}

// A tiny in-memory PostgREST stand-in for the filters the checker uses.
function queryChain(table: string) {
  const predicates: ((row: Row) => boolean)[] = [];
  const result = () => ({ data: tables[table].filter((row) => predicates.every((p) => p(row))) });
  const chain = {
    select: () => chain,
    eq: (column: string, value: unknown) => {
      predicates.push((row) => row[column] === value);
      return chain;
    },
    neq: (column: string, value: unknown) => {
      predicates.push((row) => row[column] !== value);
      return chain;
    },
    is: (column: string, value: null) => {
      predicates.push((row) => (row[column] ?? null) === value);
      return chain;
    },
    gte: (column: string, value: string) => {
      predicates.push((row) => String(row[column]) >= value);
      return chain;
    },
    lte: (column: string, value: string) => {
      predicates.push((row) => String(row[column]) <= value);
      return chain;
    },
    like: () => chain,
    maybeSingle: async () => ({ data: result().data[0] ?? null, error: null }),
    then: (resolve: (value: { data: Row[]; error: null }) => void) =>
      resolve({ ...result(), error: null }),
  };
  return chain;
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => queryChain(table),
    rpc: (procedure: string, args: Row) => rpcMock(procedure, args),
  }),
}));

function trip(id: string, leadGuideId: string | null): Row {
  return {
    id,
    trip_name: `Reis ${id}`,
    start_date: daysFromToday(DAYS_UNTIL_DEPARTURE),
    organization_id: 'org-1',
    status: 'planned',
    lead_guide_id: leadGuideId,
  };
}

// Card #610: a group's guides are its group_guides rows (embedded by the checker).
function group1(tripId: string, guideId: string | null): Row {
  return {
    id: `group-${tripId}`,
    group_name: 'Groep 1',
    trip_id: tripId,
    group_guides: guideId ? [{ guide_id: guideId }] : [],
  };
}

function alertedTripIds(): unknown[] {
  return rpcMock.mock.calls.map(([, args]) => args.p_trip_id);
}

beforeEach(() => {
  rpcMock.mockClear();
  tables.trips = [];
  tables.groups = [];
  tables.org_alerts = [];
});

// Card #604 (AC 12): the reminder still finds upcoming trips created without a guide.
describe('checkMissingGuides for trips without a guide', () => {
  it('raises a reminder for an upcoming trip created without a guide', async () => {
    tables.trips = [trip('no-guide', null)];
    tables.groups = [group1('no-guide', null)];
    const { checkMissingGuides } = await import('@/lib/services/cron/missing-guides-checker');

    const result = await checkMissingGuides();

    expect(result).toMatchObject({ success: true, alertsCreated: 1 });
    expect(alertedTripIds()).toEqual(['no-guide']);
  });

  it('raises no reminder for a trip whose guide is on group 1', async () => {
    tables.trips = [trip('with-guide', 'guide-1'), trip('no-guide', null)];
    tables.groups = [group1('with-guide', 'guide-1'), group1('no-guide', null)];
    const { checkMissingGuides } = await import('@/lib/services/cron/missing-guides-checker');

    await checkMissingGuides();

    expect(alertedTripIds()).toEqual(['no-guide']);
  });

  it('skips a guide-less trip that already has an open reminder', async () => {
    tables.trips = [trip('no-guide', null)];
    tables.groups = [group1('no-guide', null)];
    tables.org_alerts = [
      {
        id: 'alert-1',
        trip_id: 'no-guide',
        category: 'operational',
        title: 'Geen begeleider toegewezen',
        is_resolved: false,
      },
    ];
    const { checkMissingGuides } = await import('@/lib/services/cron/missing-guides-checker');

    const result = await checkMissingGuides();

    expect(result).toMatchObject({ alertsCreated: 0, alertsSkipped: 1 });
    expect(rpcMock).not.toHaveBeenCalled();
  });
});
