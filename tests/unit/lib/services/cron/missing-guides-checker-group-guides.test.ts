import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #610: a group is "without a guide" when it has no group_guides row.

type Row = Record<string, unknown>;

const DAYS_UNTIL_DEPARTURE = 5;

const tables: Record<string, Row[]> = { trips: [], groups: [], org_alerts: [] };
const rpcMock = vi.fn(async (_procedure: string, _args: Row) => ({ data: 'alert', error: null }));

function inFiveDays(): string {
  const date = new Date();
  date.setDate(date.getDate() + DAYS_UNTIL_DEPARTURE);
  return date.toISOString().split('T')[0];
}

function queryChain(table: string) {
  const predicates: ((row: Row) => boolean)[] = [];
  const rows = () => tables[table].filter((row) => predicates.every((matches) => matches(row)));
  const chain = {
    select: () => chain,
    eq: (column: string, value: unknown) => {
      predicates.push((row) => row[column] === value);
      return chain;
    },
    neq: () => chain,
    gte: () => chain,
    lte: () => chain,
    like: () => chain,
    maybeSingle: async () => ({ data: rows()[0] ?? null, error: null }),
    then: (resolve: (value: { data: Row[]; error: null }) => void) =>
      resolve({ data: rows(), error: null }),
  };
  return chain;
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => queryChain(table),
    rpc: (procedure: string, args: Row) => rpcMock(procedure, args),
  }),
}));

function group(id: string, guideIds: string[]): Row {
  return {
    id,
    group_name: `Groep ${id}`,
    trip_id: 'trip-1',
    group_guides: guideIds.map((guideId) => ({ guide_id: guideId })),
  };
}

function alertedGroupLinks(): unknown[] {
  return rpcMock.mock.calls.map(([, args]) => args.p_action_link);
}

beforeEach(() => {
  rpcMock.mockClear();
  tables.trips = [
    { id: 'trip-1', trip_name: 'Reis', start_date: inFiveDays(), organization_id: 'org-1' },
  ];
  tables.org_alerts = [];
});

describe('checkMissingGuides with group_guides', () => {
  it('alerts only for groups that have no linked guide', async () => {
    tables.groups = [group('1', ['guide-1']), group('2', ['guide-1', 'guide-2']), group('3', [])];
    const { checkMissingGuides } = await import('@/lib/services/cron/missing-guides-checker');

    const result = await checkMissingGuides();

    expect(result).toMatchObject({ success: true, alertsCreated: 1, checked: 1 });
    expect(alertedGroupLinks()).toEqual(['/dashboard/organisator/reizen/trip-1/groepen/3']);
  });
});
