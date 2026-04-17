import { sendBrandedPaymentReminder } from '@/lib/email';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';

import { InternalEmailError, InternalValidationError } from './internal-service-errors';

// -----------------------------------------------------------
// Types
// -----------------------------------------------------------

interface PaymentReminderInput {
  bookingId?: string;
  customerEmail: string;
  customerName: string;
  bookingNumber: string;
  tripName: string;
  startDate: string;
  outstandingBalance: number;
  organisationId: string;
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
    !input.customerEmail ||
    !input.customerName ||
    !input.bookingNumber ||
    !input.tripName ||
    !input.startDate ||
    typeof input.outstandingBalance !== 'number' ||
    !input.organisationId;

  if (missingFields) {
    throw new InternalValidationError(
      'customerEmail, customerName, bookingNumber, tripName, startDate, outstandingBalance, organisationId are required',
    );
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

  const { branding } = await getOrganizationBranding(input.organisationId);

  const emailResult = await sendBrandedPaymentReminder({
    to: input.customerEmail,
    customerName: input.customerName,
    bookingNumber: input.bookingNumber,
    tripName: input.tripName,
    startDate: input.startDate,
    outstandingBalance: formatOutstandingBalance(input.outstandingBalance),
    paymentLink: buildPaymentLink(),
    branding,
    organisationId: input.organisationId,
  });

  if (!emailResult.success) {
    throw new InternalEmailError('Failed to send email', emailResult.error);
  }

  return { success: true, email: input.customerEmail };
}
