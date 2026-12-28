import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tripService } from '@/lib/repositories/trip-repository';

// The organizer trip list (/reizen) renders the DB order as is. Many trips share a
// start date, so the query needs a unique final sort key, or two organizers of the
// same organization can see the same trips in a different order (UC-PLAT-017).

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

vi.mock('@/lib/supabase/client', () => ({
  supabase: { from: () => buildQuery() },
}));

beforeEach(() => {
  orderCalls.length = 0;
  filters.length = 0;
});

describe('tripService.getSummaryByOrganizationId', () => {
  it('orders by start date (newest first), then by id as a stable tie-break', async () => {
    await tripService.getSummaryByOrganizationId(ORG_ID);

    expect(orderCalls).toEqual([
      { column: 'start_date', options: { ascending: false } },
      { column: 'id', options: { ascending: true } },
    ]);
  });
});

// Card #766: the Umrah lists show Umrah trips; the Hadj section asks for the Hajj trips.
describe('tripService.getSummaryByOrganizationId trip type', () => {
  it('lists Umrah trips unless asked otherwise', async () => {
    await tripService.getSummaryByOrganizationId(ORG_ID);

    expect(filters).toEqual([
      ['organization_id', ORG_ID],
      ['type', 'umrah'],
    ]);
  });

  it('lists the Hajj trips for the Hadj section', async () => {
    await tripService.getSummaryByOrganizationId(ORG_ID, 'hajj');

    expect(filters).toContainEqual(['type', 'hajj']);
  });
});
