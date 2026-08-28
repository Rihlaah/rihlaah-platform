import { sendBrandedPaymentReminder } from '@/lib/email';
import { resolvePaymentLink } from '@/lib/services/booking/payment-reminder-service';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import {
  InternalEmailError,
  InternalNotFoundError,
  InternalPaymentLinkError,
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

interface BookingWithTripStartDate {
  id: string;
  trip: { start_date: string | null } | null;
}

async function verifyBookingAndGetTripStartDate(params: {
  bookingId: string;
  organizationId: string;
}): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('bookings')
    .select('id, trip:trips!left(start_date)')
    .eq('id', params.bookingId)
    .eq('organization_id', params.organizationId)
    .single();

  if (error || !data) {
    console.error('[internal-payment-reminder-service] booking lookup failed:', error);
    throw new InternalNotFoundError('Booking not found');
  }

  return (data as unknown as BookingWithTripStartDate).trip?.start_date ?? null;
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

/**
 * Resolves the same real `/pay/<paymentId>` link the manual reminder flow
 * sends. A reminder is worthless without it, so a failed resolution throws
 * instead of degrading: the route then answers non-2xx and the cron leaves
 * `payment_reminder_sent` false, retrying the booking on its next run.
 */
async function resolveRequiredPaymentLink(bookingId: string, amount: number): Promise<string> {
  const paymentLink = await resolvePaymentLink(bookingId, amount);

  if (!paymentLink) {
    console.error(
      '[internal-payment-reminder-service] payment link resolution failed for booking:',
      bookingId,
    );
    throw new InternalPaymentLinkError('Failed to resolve payment link');
  }

  return paymentLink;
}

// -----------------------------------------------------------
// Main service function
// -----------------------------------------------------------

export async function sendPaymentReminder(
  input: PaymentReminderInput,
): Promise<PaymentReminderResult> {
  validatePaymentReminderInput(input);
  const tripStartDateIso = await verifyBookingAndGetTripStartDate({
    bookingId: input.bookingId,
    organizationId: input.organizationId,
  });

  const paymentLink = await resolveRequiredPaymentLink(input.bookingId, input.outstandingBalance);
  const { branding } = await getOrganizationBranding(input.organizationId);

  const emailResult = await sendBrandedPaymentReminder({
    to: input.customerEmail,
    customerName: input.customerName,
    bookingNumber: input.bookingNumber,
    tripName: input.tripName,
    startDate: input.startDate,
    startDateIso: tripStartDateIso ?? undefined,
    outstandingBalance: formatOutstandingBalance(input.outstandingBalance),
    paymentLink,
    branding,
    organizationId: input.organizationId,
  });

  if (!emailResult.success) {
    throw new InternalEmailError('Failed to send email', emailResult.error);
  }

  return { success: true, email: input.customerEmail };
}
