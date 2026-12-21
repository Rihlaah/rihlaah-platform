import { beforeEach, describe, expect, it, vi } from 'vitest';

// The dashboard shows the two soonest upcoming trips of this list. Many trips share a start
// date, so the query needs a unique final sort key, or two organizers of the same organization
// can be shown different trips (UC-PLAT-017).

const ORG_ID = '00000000-0000-0000-0000-0000000000aa';

type OrderCall = { column: string; options: { ascending: boolean } };
const orderCalls: OrderCall[] = [];

function buildQuery() {
  const query = {
    select: () => query,
    eq: () => query,
    order: (column: string, options: { ascending: boolean }) => {
      orderCalls.push({ column, options });
      return query;
    },
    then: (resolve: (value: { data: unknown[]; error: null }) => unknown) =>
      resolve({ data: [], error: null }),
  };
  return query;
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: () => buildQuery() }),
}));
vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: vi.fn(async () => ({ organizationId: ORG_ID })),
}));

beforeEach(() => {
  orderCalls.length = 0;
});

describe('getOrganizerDashboardTrips', () => {
  it('orders by start date (newest first), then by id as a stable tie-break', async () => {
    const { getOrganizerDashboardTrips } =
      await import('@/lib/services/organizer/organizer-dashboard-trips-service');

    await getOrganizerDashboardTrips({ authHeader: 'Bearer token', organizationId: ORG_ID });

    expect(orderCalls).toEqual([
      { column: 'start_date', options: { ascending: false } },
      { column: 'id', options: { ascending: true } },
    ]);
  });
});
