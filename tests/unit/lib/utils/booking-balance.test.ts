import { describe, expect, it } from 'vitest';

import { canRegisterPayment, computeOutstandingBalance } from '@/lib/utils/booking-balance';

const SMALLEST_OPEN_AMOUNT = 0.01;
const THIRTY_CENTS = 0.3;
const TEN_CENTS = 0.1;
const TWENTY_CENTS = 0.2;
const THREE_HUNDRED = 300;

describe('computeOutstandingBalance', () => {
  it('subtracts what is paid', () => {
    expect(
      computeOutstandingBalance({ totalAmount: 600, paidAmount: 300, isCancelled: false }),
    ).toBe(THREE_HUNDRED);
  });

  it('never goes negative when overpaid', () => {
    expect(
      computeOutstandingBalance({ totalAmount: 300, paidAmount: 400, isCancelled: false }),
    ).toBe(0);
  });

  it('is zero for a cancelled booking', () => {
    expect(computeOutstandingBalance({ totalAmount: 600, paidAmount: 0, isCancelled: true })).toBe(
      0,
    );
  });

  it('avoids floating point residue', () => {
    expect(
      computeOutstandingBalance({
        totalAmount: THIRTY_CENTS,
        paidAmount: TEN_CENTS,
        isCancelled: false,
      }),
    ).toBe(TWENTY_CENTS);
  });
});

describe('canRegisterPayment', () => {
  it('is only true while something is open', () => {
    expect(canRegisterPayment(SMALLEST_OPEN_AMOUNT)).toBe(true);
    expect(canRegisterPayment(0)).toBe(false);
  });
});
