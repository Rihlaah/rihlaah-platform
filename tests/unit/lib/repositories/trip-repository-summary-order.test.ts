import { beforeEach, describe, expect, it, vi } from 'vitest';

// The organizer trip list (/reizen) renders the DB order as is. Many trips share a
// start date, so the query needs a unique final sort key, or two organizers of the
// same organization can see the same trips in a different order (UC-PLAT-017).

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

vi.mock('@/lib/supabase/client', () => ({
  supabase: { from: () => buildQuery() },
}));

beforeEach(() => {
  orderCalls.length = 0;
});

describe('tripService.getSummaryByOrganizationId', () => {
  it('orders by start date (newest first), then by id as a stable tie-break', async () => {
    const { tripService } = await import('@/lib/repositories/trip-repository');

    await tripService.getSummaryByOrganizationId(ORG_ID);

    expect(orderCalls).toEqual([
      { column: 'start_date', options: { ascending: false } },
      { column: 'id', options: { ascending: true } },
    ]);
  });
});
