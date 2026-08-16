import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ── Generic in-memory table fake ─────────────────────────────────────────────
// fetchAdminStatistics() issues many differently-filtered queries against the
// same few tables (bookings, users, organizations, trips, trip_pilgrims). A
// tiny filter engine over fixture arrays lets every one of those queries run
// through the real filtering logic instead of hand-stubbing each call shape.

type Row = Record<string, unknown>;

function applyOp(rows: Row[], op: string, args: unknown[]): Row[] {
  const [col, a, b] = args as [string, unknown, unknown];
  switch (op) {
    case 'eq':
      return rows.filter((row) => row[col] === a);
    case 'gte':
      return rows.filter((row) => String(row[col]) >= String(a));
    case 'lte':
      return rows.filter((row) => String(row[col]) <= String(a));
    case 'in':
      return rows.filter((row) => (a as unknown[]).includes(row[col]));
    case 'contains':
      return rows.filter((row) => {
        const value = row[col];
        return Array.isArray(value) && (a as unknown[]).every((item) => value.includes(item));
      });
    case 'not':
      // Only usage in this service is `.not(col, 'is', null)`.
      return b === null ? rows.filter((row) => row[col] !== null && row[col] !== undefined) : rows;
    default:
      return rows;
  }
}

function makeQuery(rows: Row[]) {
  let working = [...rows];
  const query = {
    select: () => query,
    eq: (...args: unknown[]) => {
      working = applyOp(working, 'eq', args);
      return query;
    },
    gte: (...args: unknown[]) => {
      working = applyOp(working, 'gte', args);
      return query;
    },
    lte: (...args: unknown[]) => {
      working = applyOp(working, 'lte', args);
      return query;
    },
    in: (...args: unknown[]) => {
      working = applyOp(working, 'in', args);
      return query;
    },
    contains: (...args: unknown[]) => {
      working = applyOp(working, 'contains', args);
      return query;
    },
    not: (...args: unknown[]) => {
      working = applyOp(working, 'not', args);
      return query;
    },
    order: () => query,
    limit: (limitCount: number) => {
      working = working.slice(0, limitCount);
      return query;
    },
    maybeSingle: async () => ({ data: working[0] ?? null, error: null }),
    then: (resolve: (value: { data: Row[]; count: number; error: null }) => void) =>
      resolve({ data: working, count: working.length, error: null }),
  };
  return query;
}

let organizationsFixture: Row[] = [];
let usersFixture: Row[] = [];
let bookingsFixture: Row[] = [];
let rpcResponse: { data: Row; error: null } = {
  data: { total_revenue: 0, rooms_revenue: 0, extras_revenue: 0, total_bookings: 0 },
  error: null,
};

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    rpc: async () => rpcResponse,
    from: (table: string) => {
      if (table === 'organizations') {
        return makeQuery(organizationsFixture);
      }
      if (table === 'users') {
        return makeQuery(usersFixture);
      }
      if (table === 'bookings') {
        return makeQuery(bookingsFixture);
      }
      if (table === 'trips' || table === 'trip_pilgrims') {
        return makeQuery([]);
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  }),
}));

const DATE_RANGE = { startDate: '2026-01-01', endDate: '2026-12-31' };
const TOP_ORGANISATIONS_LIMIT = 5;

beforeEach(() => {
  organizationsFixture = [];
  usersFixture = [];
  bookingsFixture = [];
  rpcResponse = {
    data: { total_revenue: 0, rooms_revenue: 0, extras_revenue: 0, total_bookings: 0 },
    error: null,
  };
});

afterEach(() => {
  vi.clearAllMocks();
});

function makeConfirmedBooking(overrides: Partial<Row>): Row {
  return {
    payment_status: 'paid',
    payment_provider: 'stripe',
    booking_status: 'confirmed',
    created_at: '2026-06-01T10:00:00Z',
    total_amount: 100,
    pilgrims_count: 1,
    organization_id: 'org-generic',
    organizations: { company_name: 'Generic Org' },
    ...overrides,
  };
}

describe('TC-ANALYTICS-02: admin statistics date-range KPI structure', () => {
  it('returns the required KPI fields with a cancellation rate between 0 and 100', async () => {
    bookingsFixture = [
      makeConfirmedBooking({ booking_status: 'confirmed' }),
      makeConfirmedBooking({ booking_status: 'cancelled' }),
    ];

    const { fetchAdminStatistics } = await import('@/lib/services/admin/admin-statistics-service');

    const { data } = await fetchAdminStatistics(DATE_RANGE);

    expect(data).toBeDefined();
    expect(data!.kpis.cancellation_rate).toBeGreaterThanOrEqual(0);
    expect(data!.kpis.cancellation_rate).toBeLessThanOrEqual(100);
    expect(data!).toHaveProperty('payment_status.paid');
    expect(data!).toHaveProperty('payment_status.unpaid');
  });

  it('caps top_organizations at 5 entries, sorted by revenue descending', async () => {
    bookingsFixture = Array.from({ length: 6 }, (_, index) =>
      makeConfirmedBooking({
        organization_id: `org-${index}`,
        organizations: { company_name: `Org ${index}` },
        total_amount: (index + 1) * 100,
      }),
    );

    const { fetchAdminStatistics } = await import('@/lib/services/admin/admin-statistics-service');

    const { data } = await fetchAdminStatistics(DATE_RANGE);

    expect(data!.top_organizations).toHaveLength(TOP_ORGANISATIONS_LIMIT);
    expect(data!.top_organizations[0].name).toBe('Org 5');
    expect(data!.top_organizations.map((org) => org.name)).not.toContain('Org 0');
  });

  it('returns the booking timeline sorted chronologically ascending', async () => {
    bookingsFixture = [
      makeConfirmedBooking({ created_at: '2026-06-03T10:00:00Z' }),
      makeConfirmedBooking({ created_at: '2026-06-01T10:00:00Z' }),
      makeConfirmedBooking({ created_at: '2026-06-02T10:00:00Z' }),
    ];

    const { fetchAdminStatistics } = await import('@/lib/services/admin/admin-statistics-service');

    const { data } = await fetchAdminStatistics(DATE_RANGE);

    expect(data!.timeline.map((entry) => entry.date)).toEqual([
      '2026-06-01',
      '2026-06-02',
      '2026-06-03',
    ]);
  });
});

describe('TC-ANALYTICS-07: organisation activity 5-day login window', () => {
  const FIXED_NOW = new Date('2026-06-06T12:00:00Z');

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(FIXED_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const DAYS_OUTSIDE_WINDOW = 6;
  const DAYS_INSIDE_WINDOW = 2;

  it('classifies an org whose organizer logged in 6 days ago as inactive, and 2 days ago as active', async () => {
    const sixDaysAgo = new Date(FIXED_NOW);
    sixDaysAgo.setDate(sixDaysAgo.getDate() - DAYS_OUTSIDE_WINDOW);
    const twoDaysAgo = new Date(FIXED_NOW);
    twoDaysAgo.setDate(twoDaysAgo.getDate() - DAYS_INSIDE_WINDOW);

    organizationsFixture = [
      { id: 'org-x', company_name: 'Org X (stale login)' },
      { id: 'org-y', company_name: 'Org Y (recent login)' },
    ];
    usersFixture = [
      {
        organization_id: 'org-x',
        role: ['organizer'],
        last_login: sixDaysAgo.toISOString(),
        organizations: { id: 'org-x', company_name: 'Org X (stale login)' },
      },
      {
        organization_id: 'org-y',
        role: ['organizer'],
        last_login: twoDaysAgo.toISOString(),
        organizations: { id: 'org-y', company_name: 'Org Y (recent login)' },
      },
    ];

    const { fetchAdminStatistics } = await import('@/lib/services/admin/admin-statistics-service');

    const { data } = await fetchAdminStatistics(DATE_RANGE);

    const activeNames = data!.organizations.active_list.map((org) => org.name);
    const inactiveNames = data!.organizations.inactive_list.map((org) => org.name);

    expect(activeNames).toContain('Org Y (recent login)');
    expect(activeNames).not.toContain('Org X (stale login)');
    expect(inactiveNames).toContain('Org X (stale login)');

    const inactiveOrgX = data!.organizations.inactive_list.find(
      (org) => org.name === 'Org X (stale login)',
    );
    expect(inactiveOrgX?.lastLogin).toBe(sixDaysAgo.toISOString());
  });
});
