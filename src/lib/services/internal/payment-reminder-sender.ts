import { sendBrandedPaymentReminder } from '@/lib/email';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';

interface ReminderInput {
  customerEmail: string;
  customerName: string;
  bookingNumber: string;
  tripName: string;
  startDate: string;
  outstandingBalance: number;
  organisationId: string;
}

function formatCurrencyEur(amount: number): string {
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
  }).format(amount);
}

function buildPaymentLink(): string {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://app.rihlaah.com';
  return `${siteUrl}/dashboard/reiziger`;
}

export async function sendPaymentReminderEmail(input: ReminderInput): Promise<{
  success: boolean;
  email?: string;
  error?: string;
}> {
  const { branding } = await getOrganizationBranding(input.organisationId);

  const emailResult = await sendBrandedPaymentReminder({
    to: input.customerEmail,
    customerName: input.customerName,
    bookingNumber: input.bookingNumber,
    tripName: input.tripName,
    startDate: input.startDate,
    outstandingBalance: formatCurrencyEur(input.outstandingBalance),
    paymentLink: buildPaymentLink(),
    branding,
    organisationId: input.organisationId,
  });

  if (!emailResult.success) {
    console.error('[reminder] Failed to send email:', emailResult.error);
    return { success: false, error: 'Failed to send email' };
  }

  return { success: true, email: input.customerEmail };
}
