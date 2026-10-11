import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { BookingConflictError, BookingNotFoundError } from './booking-errors';
import { canRetryBookingPayment } from './booking-retry-eligibility';

// Card #270: lets the booking-failed retry page switch which payment method
// a still-unpaid booking checks out with. booking-checkout-service.ts's
// resolvePaymentMethodTypes() reads the booking's persisted payment_provider
// column, so the chosen method must be written here before the existing
// POST /api/booking/[bookingId]/checkout endpoint is called again — gated by
// the exact same pending/unpaid check processCheckout() itself enforces.
interface BookingStatusRow {
  booking_status: string;
  payment_status: string;
}

async function fetchBookingStatus(bookingId: string): Promise<BookingStatusRow> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('bookings')
    .select('booking_status, payment_status')
    .eq('id', bookingId)
    .single();

  if (error || !data) {
    throw new BookingNotFoundError('Booking not found');
  }
  return data as BookingStatusRow;
}

function assertRetryable(booking: BookingStatusRow): void {
  if (!canRetryBookingPayment(booking)) {
    throw new BookingConflictError('Booking can no longer be retried');
  }
}

async function persistPaymentProvider(bookingId: string, paymentProvider: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from('bookings')
    .update({ payment_provider: paymentProvider })
    .eq('id', bookingId);

  if (error) {
    throw new BookingConflictError('Failed to update payment method');
  }
}

export async function updateBookingPaymentProvider(
  bookingId: string,
  paymentProvider: string,
): Promise<void> {
  const booking = await fetchBookingStatus(bookingId);
  assertRetryable(booking);
  await persistPaymentProvider(bookingId, paymentProvider);
}
