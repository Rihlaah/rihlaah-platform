// Mirrors the two gates booking-checkout-service.ts's processCheckout()
// enforces (validateBookingStatus + validatePaymentStatus) so the
// booking-failed page can decide, server-side, whether to render the
// interactive retry-payment form or fall back to a plain return link
// (card #270). Kept independent of booking-checkout-service.ts so this page
// read never has to construct a full CheckoutParams or touch Stripe.
export interface RetryEligibilityInput {
  booking_status: string;
  payment_status: string;
}

export function canRetryBookingPayment(booking: RetryEligibilityInput): boolean {
  return booking.booking_status === 'pending' && booking.payment_status === 'unpaid';
}
