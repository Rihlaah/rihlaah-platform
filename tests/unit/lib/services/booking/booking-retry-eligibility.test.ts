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
});
