import { describe, expect, it } from 'vitest';

import { calculatePaymentSummary } from '@/lib/services/payment/payment-calculation-service';

// TC-PAY-09: outstanding balance math, including the Math.max(0, ...) guard
// that stops it from going negative on an overpayment.

describe('calculatePaymentSummary', () => {
  it('sums paid amounts and subtracts them from the total', () => {
    const result = calculatePaymentSummary(
      [
        { amount: 300, stripe_status: 'paid' },
        { amount: 200, stripe_status: 'paid' },
      ],
      600,
    );

    expect(result.totalPaid).toBe(500);
    expect(result.outstandingBalance).toBe(100);
  });

  it('never returns a negative outstanding balance on an overpayment', () => {
    const result = calculatePaymentSummary([{ amount: 700, stripe_status: 'paid' }], 600);

    expect(result.totalPaid).toBe(700);
    expect(result.outstandingBalance).toBe(0);
  });

  it('treats an empty payments list as fully outstanding', () => {
    const result = calculatePaymentSummary([], 1000);

    expect(result.totalPaid).toBe(0);
    expect(result.outstandingBalance).toBe(1000);
  });
});
