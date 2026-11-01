import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { BookingPriceResult } from '@/lib/services/booking/pricing';

const resolveBookingDiscountMock = vi.fn();

vi.mock('@/lib/services/discount/booking-discount-resolver', () => ({
  resolveBookingDiscount: (...args: unknown[]) => resolveBookingDiscountMock(...args),
}));

const PRICED = { totalAmount: 1234.5 } as BookingPriceResult;
const TOTAL_CENTS = 123450;
const PROMO_AMOUNT = 234.5;
const DISCOUNTED_CENTS = 100000;
const PROMO_ABOVE_TOTAL = 5000;

async function importGuard() {
  return import('@/lib/services/booking/creation/server-total-guard');
}

function codeOf(check: () => void): string | null {
  try {
    check();
    return null;
  } catch (error) {
    return (error as { code?: string }).code ?? 'UNEXPECTED';
  }
}

beforeEach(() => {
  resolveBookingDiscountMock.mockReset();
});

describe('serverTotalCents', () => {
  it('nets the discount and never goes below zero', async () => {
    const { serverTotalCents } = await importGuard();

    expect(serverTotalCents(PRICED, 0)).toBe(TOTAL_CENTS);
    expect(serverTotalCents(PRICED, PROMO_AMOUNT)).toBe(DISCOUNTED_CENTS);
    expect(serverTotalCents(PRICED, PROMO_ABOVE_TOTAL)).toBe(0);
  });
});

describe('assertExpectedTotal (card #297, #478)', () => {
  it('accepts a missing expectation and an equal total', async () => {
    const { assertExpectedTotal } = await importGuard();

    expect(codeOf(() => assertExpectedTotal(undefined, TOTAL_CENTS))).toBeNull();
    expect(codeOf(() => assertExpectedTotal(null, TOTAL_CENTS))).toBeNull();
    expect(codeOf(() => assertExpectedTotal(TOTAL_CENTS, TOTAL_CENTS))).toBeNull();
  });

  it('refuses a different total with PRICE_CHANGED and the new total', async () => {
    const { assertExpectedTotal } = await importGuard();

    expect(() => assertExpectedTotal(DISCOUNTED_CENTS, TOTAL_CENTS)).toThrow(
      expect.objectContaining({
        code: 'PRICE_CHANGED',
        extra: { new_total_cents: TOTAL_CENTS },
      }),
    );
  });
});

describe('resolveDiscountOrRefuse (card #297, #437/#447)', () => {
  const input = {
    discountCodeId: 'dc-1',
    organizationId: 'org-1',
    tripId: 'trip-1',
    paxCount: 2,
    priced: PRICED,
  };

  it('returns the applied discount priced from the server subtotal', async () => {
    const applied = { codeId: 'dc-1', code: 'ZOMER10', amount: 123.45 };
    resolveBookingDiscountMock.mockResolvedValue({ status: 'applied', discount: applied });
    const { resolveDiscountOrRefuse } = await importGuard();

    expect(await resolveDiscountOrRefuse(input)).toEqual(applied);
    expect(resolveBookingDiscountMock).toHaveBeenCalledWith(
      expect.objectContaining({ totalAmount: 1234.5, paxCount: 2, discountCodeId: 'dc-1' }),
    );
  });

  it('returns null without a code', async () => {
    resolveBookingDiscountMock.mockResolvedValue({ status: 'none' });
    const { resolveDiscountOrRefuse } = await importGuard();

    expect(await resolveDiscountOrRefuse({ ...input, discountCodeId: null })).toBeNull();
  });

  it('refuses with the code, the code text and the total without the code', async () => {
    resolveBookingDiscountMock.mockResolvedValue({
      status: 'refused',
      refusal: 'DISCOUNT_EXPIRED',
      code: 'ZOMER10',
    });
    const { resolveDiscountOrRefuse } = await importGuard();

    await expect(resolveDiscountOrRefuse(input)).rejects.toMatchObject({
      code: 'DISCOUNT_EXPIRED',
      extra: { new_total_cents: TOTAL_CENTS, discount_code: 'ZOMER10' },
    });
  });
});
