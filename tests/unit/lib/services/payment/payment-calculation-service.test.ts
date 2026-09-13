import { describe, expect, it } from 'vitest';

import { calculatePaymentSummary } from '@/lib/services/payment/payment-calculation-service';

// TC-PAY-09: outstanding balance math, including the Math.max(0, ...) guard
// that stops it from going negative on an overpayment.

describe('calculatePaymentSummary', () => {
  it('sums paid amounts and subtracts them from the total', () => {
    const FIRST_PAYMENT = 300;
    const SECOND_PAYMENT = 200;
    const TOTAL_AMOUNT = 600;
    const EXPECTED_PAID = FIRST_PAYMENT + SECOND_PAYMENT;
    const EXPECTED_OUTSTANDING = TOTAL_AMOUNT - EXPECTED_PAID;

    const result = calculatePaymentSummary(
      [
        { amount: FIRST_PAYMENT, stripe_status: 'paid' },
        { amount: SECOND_PAYMENT, stripe_status: 'paid' },
      ],
      TOTAL_AMOUNT,
    );

    expect(result.totalPaid).toBe(EXPECTED_PAID);
    expect(result.outstandingBalance).toBe(EXPECTED_OUTSTANDING);
  });

  it('never returns a negative outstanding balance on an overpayment', () => {
    const OVERPAYMENT_AMOUNT = 700;
    const TOTAL_AMOUNT = 600;
    const NO_OUTSTANDING_BALANCE = 0;

    const result = calculatePaymentSummary(
      [{ amount: OVERPAYMENT_AMOUNT, stripe_status: 'paid' }],
      TOTAL_AMOUNT,
    );

    expect(result.totalPaid).toBe(OVERPAYMENT_AMOUNT);
    expect(result.outstandingBalance).toBe(NO_OUTSTANDING_BALANCE);
  });

  it('treats an empty payments list as fully outstanding', () => {
    const TOTAL_AMOUNT = 1000;
    const NO_PAYMENTS_MADE = 0;

    const result = calculatePaymentSummary([], TOTAL_AMOUNT);

    expect(result.totalPaid).toBe(NO_PAYMENTS_MADE);
    expect(result.outstandingBalance).toBe(TOTAL_AMOUNT);
  });
});
