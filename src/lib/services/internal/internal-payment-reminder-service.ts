import { sendBrandedPaymentReminder } from '@/lib/email';
import { resolvePaymentLink } from '@/lib/services/booking/payment-reminder-service';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';
import { isOnlinePaymentAvailable } from '@/lib/services/payment/online-payment-availability';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import {
  InternalEmailError,
  InternalNotFoundError,
  InternalPaymentLinkError,
  InternalValidationError,
} from './internal-service-errors';

import type { OnlinePaymentOrganization } from '@/lib/services/payment/online-payment-availability';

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

interface ReminderBooking {
  id: string;
  payment_provider: string | null;
  trip: { start_date: string | null } | null;
  organization: OnlinePaymentOrganization | null;
}

const REMINDER_BOOKING_COLUMNS = `id, payment_provider, trip:trips!left(start_date),
  organization:organizations!inner(payment_processor, stripe_account_id, stripe_charges_enabled,
    mollie_profile_id, mollie_can_receive_payments, mollie_methods)`;

async function verifyAndFetchReminderBooking(params: {
  bookingId: string;
  organizationId: string;
}): Promise<ReminderBooking> {
  const { data, error } = await getSupabaseAdmin()
    .from('bookings')
    .select(REMINDER_BOOKING_COLUMNS)
    .eq('id', params.bookingId)
    .eq('organization_id', params.organizationId)
    .single();

  if (error || !data) {
    console.error('[internal-payment-reminder-service] booking lookup failed:', error);
    throw new InternalNotFoundError('Booking not found');
  }

  return data as unknown as ReminderBooking;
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

const CASH_PAYMENT_PROVIDERS = new Set(['cash', 'contant']);

/**
 * Card #608: a cash (contant) booking, or one whose organization cannot take
 * an online payment right now, gets no "Betaal nu" button: a /pay link would
 * lead nowhere, so the email shows the contact text instead.
 */
function offersOnlinePayment(booking: ReminderBooking): boolean {
  if (CASH_PAYMENT_PROVIDERS.has(booking.payment_provider ?? '')) {
    return false;
  }
  return booking.organization !== null && isOnlinePaymentAvailable(booking.organization);
}

async function resolveReminderPaymentLink(
  booking: ReminderBooking,
  amount: number,
): Promise<string | undefined> {
  return offersOnlinePayment(booking) ? resolveRequiredPaymentLink(booking.id, amount) : undefined;
}

// -----------------------------------------------------------
// Main service function
// -----------------------------------------------------------

export async function sendPaymentReminder(
  input: PaymentReminderInput,
): Promise<PaymentReminderResult> {
  validatePaymentReminderInput(input);
  const booking = await verifyAndFetchReminderBooking({
    bookingId: input.bookingId,
    organizationId: input.organizationId,
  });

  const paymentLink = await resolveReminderPaymentLink(booking, input.outstandingBalance);
  const { branding } = await getOrganizationBranding(input.organizationId);

  const emailResult = await sendBrandedPaymentReminder({
    to: input.customerEmail,
    customerName: input.customerName,
    bookingNumber: input.bookingNumber,
    tripName: input.tripName,
    startDate: input.startDate,
    startDateIso: booking.trip?.start_date ?? undefined,
    outstandingBalance: formatOutstandingBalance(input.outstandingBalance),
    outstandingAmount: input.outstandingBalance,
    paymentLink,
    branding,
    organizationId: input.organizationId,
  });

  if (!emailResult.success) {
    throw new InternalEmailError('Failed to send email', emailResult.error);
  }

  return { success: true, email: input.customerEmail };
}
