/* eslint-disable no-magic-numbers */
import { describe, expect, it } from 'vitest';

import { creditChoiceMatchesCredit } from '@/lib/services/booking/amendment/amendment-credit-choice';

const choice = (type: 'full' | 'partial' | 'none' | 'keep', o: number, c: number, r: number) => ({
  type,
  online_amount: o,
  cash_amount: c,
  retained_amount: r,
});

describe('creditChoiceMatchesCredit', () => {
  it('follows the B19 rules for a credit of 2.090', () => {
    expect(creditChoiceMatchesCredit(choice('full', 2000, 90, 0), 2090)).toBe(true);
    expect(creditChoiceMatchesCredit(choice('full', 2000, 90, 90), 2090)).toBe(false);
    expect(creditChoiceMatchesCredit(choice('partial', 1000, 0, 1090), 2090)).toBe(true);
    expect(creditChoiceMatchesCredit(choice('partial', 1000, 0, 1000), 2090)).toBe(false);
    expect(creditChoiceMatchesCredit(choice('none', 0, 0, 2090), 2090)).toBe(true);
    expect(creditChoiceMatchesCredit(choice('none', 10, 0, 2080), 2090)).toBe(false);
    expect(creditChoiceMatchesCredit(choice('keep', 0, 0, 0), 2090)).toBe(true);
    expect(creditChoiceMatchesCredit(choice('keep', 0, 0, 90), 2090)).toBe(false);
  });

  it('needs all amounts 0 without credit', () => {
    expect(creditChoiceMatchesCredit(choice('keep', 0, 0, 0), 0)).toBe(true);
    expect(creditChoiceMatchesCredit(choice('full', 0, 0, 0), 0)).toBe(true);
    expect(creditChoiceMatchesCredit(choice('none', 0, 0, 5), 0)).toBe(false);
  });

  it('compares in whole cents', () => {
    expect(creditChoiceMatchesCredit(choice('full', 0.1, 0.2, 0), 0.3)).toBe(true);
  });
});
