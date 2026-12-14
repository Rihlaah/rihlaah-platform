import { sendBrandedPaymentReceipt } from '@/lib/email';
import { logEmailToDB } from '@/lib/email/client';
import { paymentReceiptSubject } from '@/lib/email/payment-email-subjects';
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

interface PaymentReceiptInput {
  bookingId: string;
  paymentAmount: number;
  paymentMethod: string;
  organizationId: string;
}

interface PaymentReceiptResult {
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
      id, booking_number, total_amount,
      trip:trips!left(id, trip_name)
    `,
    )
    .eq('id', params.bookingId)
    .eq('organization_id', params.organizationId)
    .single();

  if (error || !data) {
    console.error('[internal-payment-receipt-service] booking lookup failed:', error);
    throw new InternalNotFoundError('Booking not found');
  }
  return data;
}

async function fetchSuccessfulPayments(bookingId: string): Promise<number> {
  const { data } = await getSupabaseAdmin()
    .from('booking_payments')
    .select('amount, stripe_status')
    .eq('booking_id', bookingId)
    .in('stripe_status', ['paid', 'succeeded']);

  return (data ?? []).reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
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

async function fetchPaymentLink(bookingId: string): Promise<string> {
  const { data } = await getSupabaseAdmin()
    .from('booking_payments')
    .select('payment_link')
    .eq('booking_id', bookingId)
    .not('payment_link', 'is', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (data?.payment_link) {
    return data.payment_link as string;
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://app.rihlaah.com';
  return `${siteUrl}/pay/${bookingId}`;
}

// The log carries the subject the booker really received and the booking's
// organization, so the organizer's mail log lists it (card #456).
async function logEmailToDatabase(params: {
  bookingId: string;
  bookingNumber: string;
  organizationId: string;
  recipientEmail: string;
  sent: { subject?: string; locale?: string };
}): Promise<void> {
  await logEmailToDB({
    bookingId: params.bookingId,
    organizationId: params.organizationId,
    email: params.recipientEmail,
    subject: params.sent.subject ?? paymentReceiptSubject(params.bookingNumber),
    category: 'payment_receipt',
    locale: params.sent.locale,
  });
}

// -----------------------------------------------------------
// Validation
// -----------------------------------------------------------

function validatePaymentReceiptInput(input: PaymentReceiptInput): void {
  if (!input.bookingId || !input.paymentAmount || !input.paymentMethod || !input.organizationId) {
    throw new InternalValidationError(
      'bookingId, paymentAmount, paymentMethod, and organizationId are required',
    );
  }
}

// -----------------------------------------------------------
// Data preparation
// -----------------------------------------------------------

async function prepareReceiptData(input: PaymentReceiptInput) {
  const booking = await fetchBookingWithTrip({
    bookingId: input.bookingId,
    organizationId: input.organizationId,
  });
  const trip = booking.trip as unknown as { id: string; trip_name: string } | null;

  const paidAmount = await fetchSuccessfulPayments(input.bookingId);
  const totalAmount = Number(booking.total_amount) || 0;
  const outstandingAmount = Math.max(0, totalAmount - paidAmount);

  const mainBooker = await fetchMainBooker(input.bookingId);
  const { branding } = await getOrganizationBranding(input.organizationId);

  const paymentLink = outstandingAmount > 0 ? await fetchPaymentLink(input.bookingId) : undefined;

  return {
    booking,
    trip,
    paidAmount,
    totalAmount,
    outstandingAmount,
    mainBooker,
    branding,
    paymentLink,
  };
}

// -----------------------------------------------------------
// Main service function
// -----------------------------------------------------------

export async function sendPaymentReceipt(
  input: PaymentReceiptInput,
): Promise<PaymentReceiptResult> {
  validatePaymentReceiptInput(input);

  const data = await prepareReceiptData(input);

  const emailResult = await sendBrandedPaymentReceipt({
    to: data.mainBooker.email!,
    customerName: buildCustomerName(data.mainBooker),
    bookingNumber: data.booking.booking_number,
    tripName: data.trip?.trip_name || 'Reis',
    paymentAmount: Number(input.paymentAmount),
    paymentMethod: input.paymentMethod,
    totalAmount: data.totalAmount,
    paidAmount: data.paidAmount,
    outstandingAmount: data.outstandingAmount,
    paymentLink: data.paymentLink,
    branding: data.branding,
    organizationId: input.organizationId,
  });

  if (!emailResult.success) {
    throw new InternalEmailError('Failed to send email', emailResult.error);
  }

  // Never throws: the email was sent, a logging failure is non-critical.
  await logEmailToDatabase({
    bookingId: input.bookingId,
    bookingNumber: data.booking.booking_number,
    organizationId: input.organizationId,
    recipientEmail: data.mainBooker.email!,
    sent: emailResult,
  });

  return { success: true, message: 'Payment receipt email sent successfully' };
}
