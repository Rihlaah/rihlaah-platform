'use server';

import { PaymentReminderEmail } from '@/emails/PaymentReminderEmail';

import { logEmailToDB, resend } from './client';

import type { EmailBranding } from '@/emails/EmailLayout';

const MILLISECONDS_PER_DAY = 86_400_000;
const TWO_WEEKS_IN_DAYS = 14;
const DAYS_PER_WEEK = 7;

function calculateDaysDifference(startDateString: string): number {
  const tripDate = new Date(startDateString);
  const today = new Date();

  today.setHours(0, 0, 0, 0);
  tripDate.setHours(0, 0, 0, 0);

  const diffTime = tripDate.getTime() - today.getTime();
  return Math.ceil(diffTime / MILLISECONDS_PER_DAY);
}

function formatDaysAsHumanReadable(diffDays: number): string {
  if (diffDays < 0) {
    return 'binnenkort';
  }
  if (diffDays < TWO_WEEKS_IN_DAYS) {
    return diffDays === 1 ? '1 dag' : `${diffDays} dagen`;
  }
  const weeks = Math.round(diffDays / DAYS_PER_WEEK);
  return weeks === 1 ? '1 week' : `${weeks} weken`;
}

function calculateTimeUntilTrip(startDateString: string): string {
  try {
    const diffDays = calculateDaysDifference(startDateString);
    return formatDaysAsHumanReadable(diffDays);
  } catch (error) {
    console.error('Error calculating time until trip:', error);
    return 'binnenkort';
  }
}

interface SendBrandedPaymentReminderParams {
  to: string;
  customerName: string;
  bookingNumber: string;
  tripName: string;
  startDate: string;
  outstandingBalance: string;
  paymentLink?: string;
  deadline?: string;
  branding: EmailBranding;
  organisationId?: string | null;
}

export const sendBrandedPaymentReminder = async ({
  to,
  customerName,
  bookingNumber,
  tripName,
  startDate,
  outstandingBalance,
  paymentLink,
  deadline = '48 uur',
  branding,
  organisationId,
}: SendBrandedPaymentReminderParams) => {
  try {
    const timeUntilTrip = calculateTimeUntilTrip(startDate);
    const subject = `Betalingsherinnering: Je ${tripName} reis over ${timeUntilTrip}`;

    const data = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      replyTo: branding.companyEmail,
      subject,
      react: PaymentReminderEmail({
        customerName,
        bookingNumber,
        tripName,
        startDate,
        outstandingBalance,
        paymentLink,
        deadline,
        branding,
      }),
    });

    if (data && !data.error) {
      await logEmailToDB({
        bookingNumber,
        email: to,
        subject,
        category: 'payment_reminder',
        organisationId: organisationId || null,
      });
    }

    return { success: true, data };
  } catch (error) {
    console.error('Failed to send branded payment reminder email:', error);
    return { success: false, error };
  }
};
