import { beforeEach, describe, expect, it, vi } from 'vitest';

// UC-CHAOS-031: parallel checkout calls for one booking each create an
// initiated row; only the earliest recent one may go on to Stripe.

interface QueryCall {
  filters: [string, string, unknown][];
  orders: [string, unknown][];
}

let rows: { id: string }[];
let queryError: { message: string } | null;
let lastQuery: QueryCall;

function makeBuilder() {
  lastQuery = { filters: [], orders: [] };
  const builder = {
    select: () => builder,
    eq: (column: string, value: unknown) => {
      lastQuery.filters.push(['eq', column, value]);
      return builder;
    },
    gte: (column: string, value: unknown) => {
      lastQuery.filters.push(['gte', column, value]);
      return builder;
    },
    order: (column: string, options: unknown) => {
      lastQuery.orders.push([column, options]);
      return builder;
    },
    limit: () => Promise.resolve({ data: queryError ? null : rows, error: queryError }),
  };
  return builder;
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: () => makeBuilder() }),
}));

const { isWinningCheckoutClaim } =
  await import('@/lib/services/booking/stripe-session/stored-stripe-sessions');

beforeEach(() => {
  rows = [];
  queryError = null;
});

describe('isWinningCheckoutClaim', () => {
  it('wins when its own row is the earliest recent initiated row', async () => {
    rows = [{ id: 'pay-mine' }];

    expect(await isWinningCheckoutClaim('bk-1', 'pay-mine')).toBe(true);
    expect(lastQuery.filters).toEqual(
      expect.arrayContaining([
        ['eq', 'booking_id', 'bk-1'],
        ['eq', 'payment_processor', 'stripe'],
        ['eq', 'stripe_status', 'initiated'],
      ]),
    );
    expect(
      lastQuery.filters.some(([kind, column]) => kind === 'gte' && column === 'created_at'),
    ).toBe(true);
    expect(lastQuery.orders).toEqual([
      ['created_at', { ascending: true }],
      ['id', { ascending: true }],
    ]);
  });

  it('loses when a parallel call claimed the booking first', async () => {
    rows = [{ id: 'pay-earlier' }];

    expect(await isWinningCheckoutClaim('bk-1', 'pay-mine')).toBe(false);
  });

  it('throws when the lookup fails', async () => {
    queryError = { message: 'db down' };

    await expect(isWinningCheckoutClaim('bk-1', 'pay-mine')).rejects.toThrow('db down');
  });
});
