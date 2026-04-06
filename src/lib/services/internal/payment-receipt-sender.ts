import { sendBrandedPaymentReceipt } from '@/lib/email';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';
import {
  calculatePaymentSummary,
  fetchLatestPaymentLink,
  fetchSuccessfulPayments,
} from '@/lib/services/payment/payment-calculation-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

interface ReceiptInput {
  bookingId: string;
  paymentAmount: number;
  paymentMethod: string;
  organisationId: string;
}

interface BookingForReceipt {
  id: string;
  booking_number: string;
  total_amount: number;
  trip: unknown;
}

interface MainBookerRecord {
  email: string;
  first_name: string | null;
  last_name: string | null;
}

async function fetchBookingForReceipt(bookingId: string) {
  const { data, error } = await getSupabaseAdmin()
    .from('bookings')
    .select('id, booking_number, total_amount, trip:trips!left(id, reisnaam)')
    .eq('id', bookingId)
    .single();

  if (error || !data) {
    return null;
  }
  return data as unknown as BookingForReceipt;
}

async function fetchMainBooker(bookingId: string): Promise<MainBookerRecord | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_pilgrims')
    .select('email, first_name, last_name')
    .eq('booking_id', bookingId)
    .eq('type', 'main')
    .single();

  if (error || !data?.email) {
    return null;
  }
  return data as MainBookerRecord;
}

function formatCustomerName(booker: MainBookerRecord): string {
  if (booker.first_name && booker.last_name) {
    return `${booker.first_name} ${booker.last_name}`;
  }
  return booker.first_name || 'Geachte klant';
}

function resolvePaymentLink(bookingId: string, existingLink?: string): string {
  if (existingLink) {
    return existingLink;
  }
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://app.rihlaah.com';
  return `${siteUrl}/pay/${bookingId}`;
}

async function logEmailToDatabase(bookingId: string, recipientEmail: string): Promise<void> {
  try {
    await getSupabaseAdmin().from('mail_logs').insert({
      booking_id: bookingId,
      recipient_email: recipientEmail,
      subject: 'Betaling ontvangen',
      category: 'payment_receipt',
    });
  } catch (logError) {
    console.error('[receipt] Email sent but not logged:', logError);
  }
}

export async function sendPaymentReceipt(input: ReceiptInput): Promise<{
  success: boolean;
  error?: string;
}> {
  const booking = await fetchBookingForReceipt(input.bookingId);
  if (!booking) {
    return { success: false, error: 'Booking not found' };
  }

  const trip = booking.trip as { id: string; reisnaam: string } | null;
  const totalAmount = Number(booking.total_amount) || 0;

  const mainBooker = await fetchMainBooker(input.bookingId);
  if (!mainBooker) {
    return { success: false, error: 'Main booker not found or has no email' };
  }

  const payments = await fetchSuccessfulPayments(input.bookingId);
  const { totalPaid, outstandingBalance } = calculatePaymentSummary(payments, totalAmount);
  const { branding } = await getOrganizationBranding(input.organisationId);

  let paymentLink: string | undefined;
  if (outstandingBalance > 0) {
    const existingLink = await fetchLatestPaymentLink(input.bookingId);
    paymentLink = resolvePaymentLink(input.bookingId, existingLink);
  }

  const emailResult = await sendBrandedPaymentReceipt({
    to: mainBooker.email,
    customerName: formatCustomerName(mainBooker),
    bookingNumber: booking.booking_number,
    tripName: trip?.reisnaam || 'Reis',
    paymentAmount: Number(input.paymentAmount),
    paymentMethod: input.paymentMethod,
    totalAmount,
    paidAmount: totalPaid,
    outstandingAmount: outstandingBalance,
    paymentLink,
    branding,
  });

  if (!emailResult.success) {
    console.error('[receipt] Failed to send email:', emailResult.error);
    return { success: false, error: 'Failed to send email' };
  }

  await logEmailToDatabase(input.bookingId, mainBooker.email);
  return { success: true };
}
