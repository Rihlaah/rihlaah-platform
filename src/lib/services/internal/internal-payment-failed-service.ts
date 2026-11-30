import { sendBrandedPaymentFailedEmail } from '@/lib/email';
import { generateCompletionToken } from '@/lib/services/booking/booking-checkout-service';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import {
  InternalEmailError,
  InternalNotFoundError,
  InternalValidationError,
} from './internal-service-errors';

// The booker's payment-failed mail (card #456, PLAT-233), called by the
// Stripe webhook (checkout.session.async_payment_failed and
// payment_intent.payment_failed) with { bookingId, paymentId, organizationId }.
// A cancelled or fully paid booking gets no mail: there is nothing to retry.

export interface PaymentFailedMailInput {
  bookingId: string;
  paymentId: string | null;
  organizationId: string | null;
}

export type PaymentFailedMailOutcome = 'sent' | 'booking_cancelled' | 'already_paid';

interface FailedPaymentBooking {
  id: string;
  booking_number: string;
  organization_id: string;
  booking_status: string | null;
  payment_status: string | null;
  trip: { trip_name: string | null } | null;
}

interface MainBooker {
  email: string;
  first_name: string | null;
  last_name: string | null;
}

async function fetchBooking(input: PaymentFailedMailInput): Promise<FailedPaymentBooking> {
  const { data, error } = await getSupabaseAdmin()
    .from('bookings')
    .select(
      'id, booking_number, organization_id, booking_status, payment_status, trip:trips!left(trip_name)',
    )
    .eq('id', input.bookingId)
    .maybeSingle();
  const booking = data as unknown as FailedPaymentBooking | null;
  const isOtherOrganization =
    Boolean(input.organizationId) && booking?.organization_id !== input.organizationId;
  if (error || !booking || isOtherOrganization) {
    console.error('[internal-payment-failed-service] booking lookup failed:', error?.message);
    throw new InternalNotFoundError('Booking not found');
  }
  return booking;
}

async function fetchMainBooker(bookingId: string): Promise<MainBooker> {
  const { data } = await getSupabaseAdmin()
    .from('booking_pilgrims')
    .select('email, first_name, last_name')
    .eq('booking_id', bookingId)
    .eq('type', 'main')
    .maybeSingle();
  if (!data?.email) {
    throw new InternalNotFoundError('Main booker not found or has no email');
  }
  return data as MainBooker;
}

function customerNameOf(booker: MainBooker): string {
  const fullName = [booker.first_name, booker.last_name].filter(Boolean).join(' ');
  return fullName || 'Geachte klant';
}

function appBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL || 'https://app.rihlaah.com'
  );
}

// The same retry page the Stripe cancel URL opens, with a completion token
// so it shows the booking in any browser (card #396).
export async function buildPaymentRetryLink(bookingId: string): Promise<string> {
  const query = new URLSearchParams({ booking_id: bookingId });
  const token = await generateCompletionToken(bookingId);
  if (token) {
    query.set('token', token);
  }
  return `${appBaseUrl()}/booking/cancel?${query.toString()}`;
}

function skipReasonOf(booking: FailedPaymentBooking): PaymentFailedMailOutcome | null {
  if (booking.booking_status === 'cancelled') {
    return 'booking_cancelled';
  }
  // A failed remainder after a deposit still deserves the mail; only a fully
  // paid booking has nothing left to retry.
  return booking.payment_status === 'paid' || booking.payment_status === 'overpaid'
    ? 'already_paid'
    : null;
}

async function sendMailFor(booking: FailedPaymentBooking): Promise<void> {
  const [booker, { branding }, retryLink] = await Promise.all([
    fetchMainBooker(booking.id),
    getOrganizationBranding(booking.organization_id),
    buildPaymentRetryLink(booking.id),
  ]);
  const result = await sendBrandedPaymentFailedEmail({
    to: booker.email,
    customerName: customerNameOf(booker),
    bookingNumber: booking.booking_number,
    tripName: booking.trip?.trip_name || 'Reis',
    retryLink,
    branding,
    bookingId: booking.id,
    organizationId: booking.organization_id,
  });
  if (!result.success) {
    throw new InternalEmailError('Failed to send email', result.error);
  }
}

export async function sendPaymentFailedMail(
  input: PaymentFailedMailInput,
): Promise<PaymentFailedMailOutcome> {
  if (!input.bookingId) {
    throw new InternalValidationError('bookingId is required');
  }
  const booking = await fetchBooking(input);
  const skipReason = skipReasonOf(booking);
  if (skipReason) {
    return skipReason;
  }
  await sendMailFor(booking);
  return 'sent';
}
