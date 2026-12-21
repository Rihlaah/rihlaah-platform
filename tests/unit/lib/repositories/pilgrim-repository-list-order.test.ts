import { beforeEach, describe, expect, it, vi } from 'vitest';

// Pilgrim lists ordered by last name alone tie on equal names (for example fixtures),
// so the order can change between requests. A unique final key keeps it stable.

const ORGANIZATION_ID = '00000000-0000-0000-0000-0000000000aa';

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

const LAST_NAME_THEN_ID: OrderCall[] = [
  { column: 'last_name', options: { ascending: true } },
  { column: 'id', options: { ascending: true } },
];

beforeEach(() => {
  orderCalls.length = 0;
});

describe('pilgrimService list order', () => {
  it('getAll orders by last name, then by id', async () => {
    const { pilgrimService } = await import('@/lib/repositories/pilgrim-repository');

    await pilgrimService.getAll();

    expect(orderCalls).toEqual(LAST_NAME_THEN_ID);
  });

  it('getByOrganizationId orders by last name, then by id', async () => {
    const { pilgrimService } = await import('@/lib/repositories/pilgrim-repository');

    await pilgrimService.getByOrganizationId(ORGANIZATION_ID);

    expect(orderCalls).toEqual(LAST_NAME_THEN_ID);
  });
});
