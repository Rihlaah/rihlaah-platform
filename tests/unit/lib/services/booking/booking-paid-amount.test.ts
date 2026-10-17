import { describe, expect, it } from 'vitest';

import { calculatePaidAmount } from '@/lib/services/booking/booking-paid-amount';

const booking = { total_amount: 5190, deposit_amount: 1000 };

describe('calculatePaidAmount', () => {
  it('counts the full total once the booking is paid', () => {
    expect(calculatePaidAmount({ ...booking, payment_status: 'paid' })).toBe(booking.total_amount);
  });

  it('counts only the deposit after a deposit payment', () => {
    expect(calculatePaidAmount({ ...booking, payment_status: 'deposit_paid' })).toBe(
      booking.deposit_amount,
    );
  });

  it('counts nothing for an unpaid or failed payment', () => {
    expect(calculatePaidAmount({ ...booking, payment_status: 'unpaid' })).toBe(0);
    expect(calculatePaidAmount({ ...booking, payment_status: null })).toBe(0);
  });
});
