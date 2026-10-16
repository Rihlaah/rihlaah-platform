import { describe, expect, it } from 'vitest';

import { centsToMollie, mollieToCents } from '@/lib/services/payments/mollie/amount';

const TWELVE_EUROS_34 = 1234;
const TWO_THOUSAND_FIVE_HUNDRED_EUROS = 250000;
const FIVE_CENTS = 5;
const FRACTIONAL_CENTS = 12.5;
const ROUND_TRIP_CENTS = 98765;

describe('centsToMollie', () => {
  it.each([
    [TWELVE_EUROS_34, '12.34'],
    [TWO_THOUSAND_FIVE_HUNDRED_EUROS, '2500.00'],
    [FIVE_CENTS, '0.05'],
    [0, '0.00'],
  ])('formats %i cents as %s EUR', (cents, value) => {
    expect(centsToMollie(cents)).toEqual({ currency: 'EUR', value });
  });

  it.each([FRACTIONAL_CENTS, -1, Number.NaN])('rejects %s', (cents) => {
    expect(() => centsToMollie(cents)).toThrow('Invalid amount in cents');
  });
});

describe('mollieToCents', () => {
  it('parses a two-decimal EUR string', () => {
    expect(mollieToCents({ currency: 'EUR', value: '12.34' })).toBe(TWELVE_EUROS_34);
    expect(mollieToCents({ currency: 'EUR', value: '2500.00' })).toBe(
      TWO_THOUSAND_FIVE_HUNDRED_EUROS,
    );
  });

  it('rejects other currencies', () => {
    expect(() => mollieToCents({ currency: 'USD', value: '1.00' })).toThrow('Unsupported');
  });

  it.each(['12.3', '12', '12.345', '-1.00', 'abc'])('rejects malformed value %s', (value) => {
    expect(() => mollieToCents({ currency: 'EUR', value })).toThrow('Invalid Mollie amount');
  });

  it('round-trips with centsToMollie', () => {
    expect(mollieToCents(centsToMollie(ROUND_TRIP_CENTS))).toBe(ROUND_TRIP_CENTS);
  });
});
