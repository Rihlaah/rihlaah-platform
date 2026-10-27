import { beforeEach, describe, expect, it, vi } from 'vitest';

let storedCode: { id: string; code: string } | null;
let rpcAnswer: { data: unknown; error: { message: string } | null };
const lookupMock = vi.fn();
const rpcMock = vi.fn(async (_procedure: string, _args: Record<string, unknown>) => rpcAnswer);

vi.mock('@/lib/services/discount/discount-code-loader', () => ({
  fetchDiscountCode: vi.fn(),
  fetchDiscountCodeById: (...args: unknown[]) => {
    lookupMock(...args);
    return Promise.resolve(storedCode);
  },
}));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({ rpc: rpcMock }) }));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: vi.fn() }));

const TOTAL_AMOUNT = 2000;
const TEN_PERCENT_OF_TOTAL_CENTS = 20000;

async function resolve(discountCodeId: string | null = 'dc-1') {
  const { resolveBookingDiscount } =
    await import('@/lib/services/discount/booking-discount-resolver');
  return resolveBookingDiscount({
    discountCodeId,
    organizationId: 'org-1',
    tripId: 'trip-1',
    totalAmount: TOTAL_AMOUNT,
    paxCount: 2,
  });
}

function answerAmount(cents: number) {
  rpcAnswer = {
    data: [{ discount_code_id: 'dc-1', discount_amount_cents: cents, code: 'ZOMER10' }],
    error: null,
  };
}

beforeEach(() => {
  storedCode = { id: 'dc-1', code: 'ZOMER10' };
  answerAmount(TEN_PERCENT_OF_TOTAL_CENTS);
  lookupMock.mockClear();
  rpcMock.mockClear();
});

describe('resolveBookingDiscount (card #297, #437/#447)', () => {
  it('applies nothing without a code id', async () => {
    expect(await resolve(null)).toEqual({ status: 'none' });
    expect(lookupMock).not.toHaveBeenCalled();
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('decides the stored code through fn_apply_discount_code', async () => {
    expect(await resolve()).toEqual({
      status: 'applied',
      discount: { codeId: 'dc-1', code: 'ZOMER10', amount: 200 },
    });
    expect(lookupMock).toHaveBeenCalledWith('dc-1', 'org-1');
    expect(rpcMock).toHaveBeenCalledWith('fn_apply_discount_code', {
      p_organization_id: 'org-1',
      p_trip_id: 'trip-1',
      p_code: 'ZOMER10',
      p_subtotal_cents: 200000,
      p_pax_count: 2,
    });
  });

  it('allows a 100 % code that brings the total to zero', async () => {
    answerAmount(TOTAL_AMOUNT * 100);

    expect(await resolve()).toMatchObject({
      status: 'applied',
      discount: { amount: TOTAL_AMOUNT },
    });
  });

  it('refuses an id that is not a code of this organization', async () => {
    storedCode = null;

    expect(await resolve()).toEqual({ status: 'refused', refusal: 'DISCOUNT_INVALID', code: null });
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it.each([
    ['DISCOUNT_INVALID', 'DISCOUNT_INVALID'],
    ['DISCOUNT_NOT_FOUND', 'DISCOUNT_INVALID'],
    ['DISCOUNT_INACTIVE', 'DISCOUNT_INVALID'],
    ['DISCOUNT_EXPIRED', 'DISCOUNT_EXPIRED'],
    ['DISCOUNT_EXHAUSTED', 'DISCOUNT_EXHAUSTED'],
    ['DISCOUNT_LIMIT_REACHED', 'DISCOUNT_EXHAUSTED'],
  ])('refuses a %s raise with %s and names the code', async (raised, refusal) => {
    rpcAnswer = { data: null, error: { message: raised } };

    expect(await resolve()).toEqual({ status: 'refused', refusal, code: 'ZOMER10' });
  });

  it('throws on an infrastructure error instead of refusing the code', async () => {
    rpcAnswer = { data: null, error: { message: 'connection reset' } };

    await expect(resolve()).rejects.toThrow('fn_apply_discount_code failed');
  });
});
