import { describe, expect, it } from 'vitest';

import {
  calculateOfficeDeposit,
  formatDepositPercentage,
  resolveDepositPercentage,
} from '@/lib/utils/office-payment-deposit';

describe('resolveDepositPercentage', () => {
  it('prefers the trip percentage over the organization default', () => {
    expect(resolveDepositPercentage({ trip: 30, organizationDefault: 25 })).toBe(30);
  });

  it('falls back to the organization default when the trip percentage is empty', () => {
    expect(resolveDepositPercentage({ trip: null, organizationDefault: 25 })).toBe(25);
    expect(resolveDepositPercentage({ trip: undefined, organizationDefault: 25 })).toBe(25);
  });

  it('returns null when both are empty or not a positive number', () => {
    expect(resolveDepositPercentage({ trip: null, organizationDefault: null })).toBeNull();
    expect(resolveDepositPercentage({ trip: 0, organizationDefault: null })).toBeNull();
    expect(resolveDepositPercentage({ trip: Number.NaN, organizationDefault: undefined })).toBeNull();
  });
});

describe('formatDepositPercentage', () => {
  it('shows whole percentages without decimals', () => {
    expect(formatDepositPercentage(25)).toBe('25%');
    expect(formatDepositPercentage(30)).toBe('30%');
  });

  it('shows decimals in Dutch notation', () => {
    expect(formatDepositPercentage(12.5)).toBe('12,5%');
  });
});

describe('calculateOfficeDeposit', () => {
  it('returns percentage and amount rounded to 2 decimals', () => {
    expect(calculateOfficeDeposit({ totalAmount: 3250, percentage: 25 })).toEqual({
      percentage: 25,
      amount: 812.5,
    });
    expect(calculateOfficeDeposit({ totalAmount: 3333, percentage: 12.5 })?.amount).toBe(416.63);
  });

  it('returns null without a usable percentage', () => {
    expect(calculateOfficeDeposit({ totalAmount: 3250, percentage: null })).toBeNull();
  });
});
