import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getOrganizerDashboardTrips } from '@/lib/services/organizer/organizer-dashboard-trips-service';

// The dashboard shows the two soonest upcoming trips of this list. Many trips share a start
// date, so the query needs a unique final sort key, or two organizers of the same organization
// can be shown different trips (UC-PLAT-017).

const ORG_ID = '00000000-0000-0000-0000-0000000000aa';

type OrderCall = { column: string; options: { ascending: boolean } };
const orderCalls: OrderCall[] = [];
const filters: [string, unknown][] = [];

function buildQuery() {
  const query = {
    select: () => query,
    eq: (column: string, value: unknown) => {
      filters.push([column, value]);
      return query;
    },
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
  filters.length = 0;
});

describe('getOrganizerDashboardTrips', () => {
  it('orders by start date (newest first), then by id as a stable tie-break', async () => {
    await getOrganizerDashboardTrips({ authHeader: 'Bearer token', organizationId: ORG_ID });

    expect(orderCalls).toEqual([
      { column: 'start_date', options: { ascending: false } },
      { column: 'id', options: { ascending: true } },
    ]);
  });

  it('shows Umrah trips only (card #766)', async () => {
    await getOrganizerDashboardTrips({ authHeader: 'Bearer token', organizationId: ORG_ID });

    expect(filters).toContainEqual(['type', 'umrah']);
  });
});
