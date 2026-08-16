import { describe, expect, it } from 'vitest';

import { calculateDiscountResult } from '@/lib/services/discount/discount-calculator';

import type { DiscountCode } from '@/lib/types';

// TC-BOOK-006: percentage / fixed-total / fixed-per-person discount math, and
// the cap that prevents a discount from exceeding the booking total.

const TOTAL_AMOUNT = 2500;
const PAX_COUNT = 2;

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
    const PERCENTAGE_VALUE = 10;
    const EXPECTED_DISCOUNT = 250;
    const discount = buildDiscount({ discount_type: 'percentage', value: PERCENTAGE_VALUE });

    expect(
      calculateDiscountResult({ discount, totalAmount: TOTAL_AMOUNT, paxCount: PAX_COUNT }),
    ).toBe(EXPECTED_DISCOUNT);
  });

  it('calculates a fixed discount scoped to the whole booking total', () => {
    const FIXED_VALUE = 100;
    const discount = buildDiscount({
      discount_type: 'fixed',
      value: FIXED_VALUE,
      discount_scope: 'total',
    });

    expect(
      calculateDiscountResult({ discount, totalAmount: TOTAL_AMOUNT, paxCount: PAX_COUNT }),
    ).toBe(FIXED_VALUE);
  });

  it('calculates a fixed discount scoped per pax, multiplied by paxCount', () => {
    // DiscountScope is 'total' | 'per_pax' (src/lib/types/booking.ts) — the
    // calculator treats any non-'total' scope as per-pax.
    const PER_PAX_VALUE = 50;
    const THREE_PAX = 3;
    const EXPECTED_DISCOUNT = PER_PAX_VALUE * THREE_PAX;
    const discount = buildDiscount({
      discount_type: 'fixed',
      value: PER_PAX_VALUE,
      discount_scope: 'per_pax',
    });

    expect(
      calculateDiscountResult({ discount, totalAmount: TOTAL_AMOUNT, paxCount: THREE_PAX }),
    ).toBe(EXPECTED_DISCOUNT);
  });

  it('caps the discount at the total amount so it never exceeds the booking price', () => {
    const HUGE_FIXED_VALUE = 9999;
    const SMALL_TOTAL_AMOUNT = 500;
    const discount = buildDiscount({
      discount_type: 'fixed',
      value: HUGE_FIXED_VALUE,
      discount_scope: 'total',
    });

    expect(
      calculateDiscountResult({ discount, totalAmount: SMALL_TOTAL_AMOUNT, paxCount: 1 }),
    ).toBe(SMALL_TOTAL_AMOUNT);
  });

  it('rounds the result to 2 decimal places', () => {
    const REPEATING_PERCENTAGE_VALUE = 33.333;
    const ROUNDED_AMOUNT = 100;
    const EXPECTED_ROUNDED_DISCOUNT = 33.33;
    const discount = buildDiscount({
      discount_type: 'percentage',
      value: REPEATING_PERCENTAGE_VALUE,
    });

    expect(calculateDiscountResult({ discount, totalAmount: ROUNDED_AMOUNT, paxCount: 1 })).toBe(
      EXPECTED_ROUNDED_DISCOUNT,
    );
  });
});
