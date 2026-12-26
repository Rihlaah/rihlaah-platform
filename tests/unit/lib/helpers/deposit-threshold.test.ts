import { describe, expect, it } from 'vitest';

import { depositIsMet, reachesDeposit } from '@/lib/helpers/deposit-threshold';

const DEPOSIT = { threshold: 500, netPaid: 199.9 };

describe('the deposit while a cash payment is registered (card #826)', () => {
  it.each([
    ['300.10', true],
    ['300.09', false],
    ['1000', true],
    ['', false],
  ])('a payment of "%s" reaches it: %s', (payment, expected) => {
    expect(reachesDeposit(DEPOSIT, payment)).toBe(expected);
  });

  it('is met below the threshold only when the organizer ticks it', () => {
    expect(depositIsMet(DEPOSIT, '10', false)).toBe(false);
    expect(depositIsMet(DEPOSIT, '10', true)).toBe(true);
  });

  it('is never sent when there is nothing to ask', () => {
    expect(depositIsMet(null, '1000', true)).toBe(false);
  });
});
