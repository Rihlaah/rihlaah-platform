import { describe, expect, it } from 'vitest';

import { canRetryBookingPayment } from '@/lib/services/booking/booking-retry-eligibility';

// Card #270: the booking-failed page only offers a retry-payment form while
// the booking is still exactly in the state booking-checkout-service.ts's
// own processCheckout() requires (booking_status 'pending' AND payment_status
// 'unpaid') — anything else (already paid, already cancelled, marked failed
// by the Stripe webhook) falls back to the plain "Terug naar reisinformatie"
// link instead of a payment form that would just error out server-side.
describe('canRetryBookingPayment', () => {
  it('allows retry for a pending, unpaid booking', () => {
    expect(canRetryBookingPayment({ booking_status: 'pending', payment_status: 'unpaid' })).toBe(
      true,
    );
  });

  it.each(['confirmed', 'cancelled'])('rejects when booking_status is %s', (bookingStatus) => {
    expect(
      canRetryBookingPayment({ booking_status: bookingStatus, payment_status: 'unpaid' }),
    ).toBe(false);
  });

  it.each(['paid', 'deposit_paid', 'awaiting_payment', 'failed', 'refunded'])(
    'rejects when payment_status is %s',
    (paymentStatus) => {
      expect(
        canRetryBookingPayment({ booking_status: 'pending', payment_status: paymentStatus }),
      ).toBe(false);
    },
  );

  // Card #563: once the trip has departed (start date today or earlier in
  // Amsterdam) the booking can no longer be paid, so no retry form either.
  const NOW = new Date('2026-10-27T23:30:00Z'); // 2026-10-28 in Amsterdam
  const RETRYABLE = { booking_status: 'pending', payment_status: 'unpaid' };

  it.each(['2026-10-27', '2026-10-28'])('rejects when the trip started on %s', (startDate) => {
    expect(canRetryBookingPayment({ ...RETRYABLE, trip_start_date: startDate }, NOW)).toBe(false);
  });

  it('allows retry when the trip starts tomorrow', () => {
    expect(canRetryBookingPayment({ ...RETRYABLE, trip_start_date: '2026-10-29' }, NOW)).toBe(true);
  });
});
