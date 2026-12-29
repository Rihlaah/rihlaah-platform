// What the public result pages (/booking/success, /booking/cancel and the
// checkout templates) may tell the booker, derived ONLY from the stored
// booking (card #445). A return URL such as ?session_id= or ?status=success
// proves nothing: the webhook decides when money has arrived.

export type BookingResultState = 'cancelled' | 'paid' | 'cash_received' | 'processing';

export interface BookingResultSource {
  booking_status: string | null;
  payment_status: string | null;
  payment_method: string | null;
  payment_provider: string | null;
}

const SETTLED_PAYMENT_STATUSES = ['paid', 'deposit_paid', 'partially_paid', 'overpaid'];

export function isBookingPaymentSettled(booking: BookingResultSource): boolean {
  return SETTLED_PAYMENT_STATUSES.includes(booking.payment_status ?? '');
}

function isCashMethod(value: string | null): boolean {
  const method = (value ?? '').toLowerCase();
  return method === 'cash' || method.includes('contant');
}

export function isCashBooking(booking: BookingResultSource): boolean {
  return isCashMethod(booking.payment_provider) || isCashMethod(booking.payment_method);
}

export function resolveBookingResultState(booking: BookingResultSource): BookingResultState {
  if (booking.booking_status === 'cancelled') {
    return 'cancelled';
  }
  if (isBookingPaymentSettled(booking)) {
    return 'paid';
  }
  return isCashBooking(booking) ? 'cash_received' : 'processing';
}
