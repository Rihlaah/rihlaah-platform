export type SuccessVariant = 'confirmation' | 'cancelled';

// A Mollie payment can land after the booking was cancelled; the success page
// must not claim such a booking is confirmed.
export function getSuccessVariant(booking: { booking_status?: string | null }): SuccessVariant {
  return booking.booking_status === 'cancelled' ? 'cancelled' : 'confirmation';
}
