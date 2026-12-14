import { sendBrandedPaymentLinkEmail } from '@/lib/email/payment-link';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import {
  InternalEmailError,
  InternalNotFoundError,
  InternalValidationError,
} from './internal-service-errors';

// -----------------------------------------------------------
// Types
// -----------------------------------------------------------

interface PaymentLinkInput {
  bookingId: string;
  paymentAmount: number;
  paymentLink: string;
  organizationId: string;
}

interface PaymentLinkResult {
  success: boolean;
  message: string;
}

interface BookerRecord {
  email: string | null;
  first_name: string | null;
  last_name: string | null;
}

// -----------------------------------------------------------
// Data fetching
// -----------------------------------------------------------

async function fetchBookingWithTrip(params: { bookingId: string; organizationId: string }) {
  const { data, error } = await getSupabaseAdmin()
    .from('bookings')
    .select(
      `
      id, booking_number,
      trip:trips!left(id, trip_name)
    `,
    )
    .eq('id', params.bookingId)
    .eq('organization_id', params.organizationId)
    .single();

  if (error || !data) {
    console.error('[internal-payment-link-service] booking lookup failed:', error);
    throw new InternalNotFoundError('Booking not found');
  }
  return data;
}

async function fetchMainBooker(bookingId: string): Promise<BookerRecord> {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_pilgrims')
    .select('email, first_name, last_name')
    .eq('booking_id', bookingId)
    .eq('type', 'main')
    .single();

  if (error || !data?.email) {
    throw new InternalNotFoundError('Main booker not found or has no email');
  }
  return data as BookerRecord;
}

// -----------------------------------------------------------
// Helpers
// -----------------------------------------------------------

function buildCustomerName(booker: BookerRecord): string {
  if (booker.first_name && booker.last_name) {
    return `${booker.first_name} ${booker.last_name}`;
  }
  return booker.first_name || 'Geachte klant';
}

function formatCurrencyEur(amount: number): string {
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
  }).format(amount);
}

// -----------------------------------------------------------
// Validation
// -----------------------------------------------------------

function validateInput(input: PaymentLinkInput): void {
  if (!input.bookingId || !input.paymentAmount || !input.paymentLink || !input.organizationId) {
    throw new InternalValidationError(
      'bookingId, paymentAmount, paymentLink, and organizationId are required',
    );
  }
}

// -----------------------------------------------------------
// Main service function
// -----------------------------------------------------------

export async function sendPaymentLinkEmail(input: PaymentLinkInput): Promise<PaymentLinkResult> {
  validateInput(input);

  const booking = await fetchBookingWithTrip({
    bookingId: input.bookingId,
    organizationId: input.organizationId,
  });
  const trip = booking.trip as unknown as { id: string; trip_name: string } | null;
  const mainBooker = await fetchMainBooker(input.bookingId);
  const { branding } = await getOrganizationBranding(input.organizationId);

  const emailResult = await sendBrandedPaymentLinkEmail({
    to: mainBooker.email!,
    customerName: buildCustomerName(mainBooker),
    bookingNumber: booking.booking_number,
    tripName: trip?.trip_name || 'Reis',
    amount: formatCurrencyEur(input.paymentAmount),
    amountValue: input.paymentAmount,
    paymentLink: input.paymentLink,
    branding,
    bookingId: input.bookingId,
    organizationId: input.organizationId,
  });

  if (!emailResult.success) {
    throw new InternalEmailError('Failed to send email', emailResult.error);
  }

  return { success: true, message: 'Payment link email sent successfully' };
}
