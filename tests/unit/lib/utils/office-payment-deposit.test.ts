import { describe, expect, it } from 'vitest';

import {
  calculateOfficeDeposit,
  formatDepositPercentage,
  resolveDepositPercentage,
} from '@/lib/utils/office-payment-deposit';

const QUARTER = 25;
const THIRTY = 30;
const HALF_STEP = 12.5;
const TOTAL = 3250;
const FRACTION_TOTAL = 3333;
const QUARTER_AMOUNT = 812.5;
const ROUNDED_AMOUNT = 416.63;

describe('resolveDepositPercentage', () => {
  it('prefers the trip percentage over the organization default', () => {
    expect(resolveDepositPercentage({ trip: THIRTY, organizationDefault: QUARTER })).toBe(THIRTY);
  });

  it('falls back to the organization default when the trip percentage is empty', () => {
    expect(resolveDepositPercentage({ trip: null, organizationDefault: QUARTER })).toBe(QUARTER);
    expect(resolveDepositPercentage({ trip: undefined, organizationDefault: QUARTER })).toBe(
      QUARTER,
    );
  });

  it('returns null when both are empty or not a positive number', () => {
    expect(resolveDepositPercentage({ trip: null, organizationDefault: null })).toBeNull();
    expect(resolveDepositPercentage({ trip: 0, organizationDefault: null })).toBeNull();
    expect(
      resolveDepositPercentage({ trip: Number.NaN, organizationDefault: undefined }),
    ).toBeNull();
  });
});

describe('formatDepositPercentage', () => {
  it('shows whole percentages without decimals', () => {
    expect(formatDepositPercentage(QUARTER)).toBe('25%');
    expect(formatDepositPercentage(THIRTY)).toBe('30%');
  });

  it('shows decimals in Dutch notation', () => {
    expect(formatDepositPercentage(HALF_STEP)).toBe('12,5%');
  });
});

describe('calculateOfficeDeposit', () => {
  it('returns percentage and amount rounded to 2 decimals', () => {
    expect(calculateOfficeDeposit({ totalAmount: TOTAL, percentage: QUARTER })).toEqual({
      percentage: QUARTER,
      amount: QUARTER_AMOUNT,
    });
    expect(
      calculateOfficeDeposit({ totalAmount: FRACTION_TOTAL, percentage: HALF_STEP })?.amount,
    ).toBe(ROUNDED_AMOUNT);
  });

  it('returns null without a usable percentage', () => {
    expect(calculateOfficeDeposit({ totalAmount: TOTAL, percentage: null })).toBeNull();
  });
});
