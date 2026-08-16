import { describe, expect, it } from 'vitest';

import { calculateDiscountResult } from '@/lib/services/discount/discount-calculator';

import type { DiscountCode } from '@/lib/types';

// TC-BOOK-006: percentage / fixed-total / fixed-per-person discount math, and
// the cap that prevents a discount from exceeding the booking total.

function buildDiscount(overrides: Partial<DiscountCode>): DiscountCode {
  return {
    id: 'dc-1',
    discount_type: 'percentage',
    value: 10,
    discount_scope: 'total',
    ...overrides,
  } as DiscountCode;
}

describe('calculateDiscountResult', () => {
  it('calculates a percentage discount of the total amount', () => {
    const discount = buildDiscount({ discount_type: 'percentage', value: 10 });
    expect(calculateDiscountResult({ discount, totalAmount: 2500, paxCount: 2 })).toBe(250);
  });

  it('calculates a fixed discount scoped to the whole booking total', () => {
    const discount = buildDiscount({ discount_type: 'fixed', value: 100, discount_scope: 'total' });
    expect(calculateDiscountResult({ discount, totalAmount: 2500, paxCount: 2 })).toBe(100);
  });

  it('calculates a fixed discount scoped per pax, multiplied by paxCount', () => {
    // DiscountScope is 'total' | 'per_pax' (src/lib/types/booking.ts) — the
    // calculator treats any non-'total' scope as per-pax.
    const discount = buildDiscount({
      discount_type: 'fixed',
      value: 50,
      discount_scope: 'per_pax',
    });
    expect(calculateDiscountResult({ discount, totalAmount: 2500, paxCount: 3 })).toBe(150);
  });

  it('caps the discount at the total amount so it never exceeds the booking price', () => {
    const discount = buildDiscount({
      discount_type: 'fixed',
      value: 9999,
      discount_scope: 'total',
    });
    expect(calculateDiscountResult({ discount, totalAmount: 500, paxCount: 1 })).toBe(500);
  });

  it('rounds the result to 2 decimal places', () => {
    const discount = buildDiscount({ discount_type: 'percentage', value: 33.333 });
    expect(calculateDiscountResult({ discount, totalAmount: 100, paxCount: 1 })).toBe(33.33);
  });
});
