import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { DiscountCodeWithTrips } from '@/lib/services/discount/discount-code-loader';

let storedCode: DiscountCodeWithTrips | null;
const lookupMock = vi.fn();

vi.mock('@/lib/services/discount/discount-code-loader', () => ({
  fetchDiscountCode: vi.fn(),
  fetchDiscountCodeById: (...args: unknown[]) => {
    lookupMock(...args);
    return Promise.resolve(storedCode);
  },
}));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: vi.fn() }));

const TOTAL_AMOUNT = 2000;
const TEN_PERCENT = 10;
const FULL_PERCENT = 100;
const TEN_PERCENT_OF_TOTAL = 200;

function code(overrides: Partial<DiscountCodeWithTrips> = {}): DiscountCodeWithTrips {
  return {
    id: 'dc-1',
    organization_id: 'org-1',
    code: 'ZOMER10',
    value: TEN_PERCENT,
    discount_type: 'percentage',
    discount_scope: 'total',
    applies_to_all_trips: true,
    min_booking_amount: null,
    max_uses: null,
    used_count: 0,
    is_active: true,
    starts_at: null,
    expires_at: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    discount_code_trips: null,
    ...overrides,
  } as DiscountCodeWithTrips;
}

async function resolve(discountCodeId: string | null = 'dc-1') {
  const { resolveBookingDiscount } =
    await import('@/lib/services/discount/booking-discount-resolver');
  return resolveBookingDiscount({
    discountCodeId,
    organizationId: 'org-1',
    tripId: 'trip-1',
    totalAmount: TOTAL_AMOUNT,
    paxCount: 1,
  });
}

beforeEach(() => {
  storedCode = code();
  lookupMock.mockClear();
});

describe('resolveBookingDiscount (card #297, #437/#447)', () => {
  it('applies nothing without a code id', async () => {
    expect(await resolve(null)).toEqual({ status: 'none' });
    expect(lookupMock).not.toHaveBeenCalled();
  });

  it('prices the discount from the stored code, scoped to the organization', async () => {
    expect(await resolve()).toEqual({
      status: 'applied',
      discount: { codeId: 'dc-1', code: 'ZOMER10', amount: TEN_PERCENT_OF_TOTAL },
    });
    expect(lookupMock).toHaveBeenCalledWith('dc-1', 'org-1');
  });

  it('allows a 100 % code that brings the total to zero', async () => {
    storedCode = code({ value: FULL_PERCENT });

    expect(await resolve()).toMatchObject({
      status: 'applied',
      discount: { amount: TOTAL_AMOUNT },
    });
  });

  it.each([
    ['an unknown id', null, 'DISCOUNT_INVALID'],
    ['an inactive code', code({ is_active: false }), 'DISCOUNT_INVALID'],
    ['a code for another trip', code({ applies_to_all_trips: false }), 'DISCOUNT_INVALID'],
    ['an expired code', code({ expires_at: '2020-01-01T00:00:00Z' }), 'DISCOUNT_EXPIRED'],
    ['a used-up code', code({ max_uses: 1, used_count: 1 }), 'DISCOUNT_EXHAUSTED'],
  ])('refuses %s with %s', async (_label, stored, refusal) => {
    storedCode = stored;

    expect(await resolve()).toMatchObject({ status: 'refused', refusal });
  });
});
