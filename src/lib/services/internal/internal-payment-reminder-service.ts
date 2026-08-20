import { sendBrandedPaymentReminder } from '@/lib/email';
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

interface PaymentReminderInput {
  bookingId: string;
  customerEmail: string;
  customerName: string;
  bookingNumber: string;
  tripName: string;
  startDate: string;
  outstandingBalance: number;
  organizationId: string;
}

interface PaymentReminderResult {
  success: boolean;
  email: string;
}

// -----------------------------------------------------------
// Validation
// -----------------------------------------------------------

function validatePaymentReminderInput(input: PaymentReminderInput): void {
  const missingFields =
    !input.bookingId ||
    !input.customerEmail ||
    !input.customerName ||
    !input.bookingNumber ||
    !input.tripName ||
    !input.startDate ||
    typeof input.outstandingBalance !== 'number' ||
    !input.organizationId;

  if (missingFields) {
    throw new InternalValidationError(
      'bookingId, customerEmail, customerName, bookingNumber, tripName, startDate, outstandingBalance, organizationId are required',
    );
  }
}

// -----------------------------------------------------------
// Tenant verification
// -----------------------------------------------------------

async function verifyBookingBelongsToOrganization(params: {
  bookingId: string;
  organizationId: string;
}): Promise<void> {
  const { data, error } = await getSupabaseAdmin()
    .from('bookings')
    .select('id')
    .eq('id', params.bookingId)
    .eq('organization_id', params.organizationId)
    .single();

  if (error || !data) {
    console.error('[internal-payment-reminder-service] booking lookup failed:', error);
    throw new InternalNotFoundError('Booking not found');
  }
}

// -----------------------------------------------------------
// Helpers
// -----------------------------------------------------------

function formatOutstandingBalance(amount: number): string {
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
  }).format(amount);
}

function buildPaymentLink(): string {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://app.rihlaah.com';
  return `${siteUrl}/dashboard/reiziger`;
}

// -----------------------------------------------------------
// Main service function
// -----------------------------------------------------------

export async function sendPaymentReminder(
  input: PaymentReminderInput,
): Promise<PaymentReminderResult> {
  validatePaymentReminderInput(input);
  await verifyBookingBelongsToOrganization({
    bookingId: input.bookingId,
    organizationId: input.organizationId,
  });

  const { branding } = await getOrganizationBranding(input.organizationId);

  const emailResult = await sendBrandedPaymentReminder({
    to: input.customerEmail,
    customerName: input.customerName,
    bookingNumber: input.bookingNumber,
    tripName: input.tripName,
    startDate: input.startDate,
    outstandingBalance: formatOutstandingBalance(input.outstandingBalance),
    paymentLink: buildPaymentLink(),
    branding,
    organizationId: input.organizationId,
  });

  if (!emailResult.success) {
    throw new InternalEmailError('Failed to send email', emailResult.error);
  }

  return { success: true, email: input.customerEmail };
}
