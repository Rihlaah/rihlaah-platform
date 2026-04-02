'use server';

import { PaymentReminderEmail } from '@/emails/PaymentReminderEmail';

import { logEmailToDB, resend } from './client';

import type { EmailBranding } from '@/emails/EmailLayout';

function calculateTimeUntilTrip(startDateString: string): string {
  try {
    const tripDate = new Date(startDateString);
    const today = new Date();

    today.setHours(0, 0, 0, 0);
    tripDate.setHours(0, 0, 0, 0);

    const diffTime = tripDate.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      return 'binnenkort';
    }

    if (diffDays < 14) {
      if (diffDays === 1) {
        return '1 dag';
      }
      return `${diffDays} dagen`;
    }

    const weeks = Math.round(diffDays / 7);
    if (weeks === 1) {
      return '1 week';
    }
    return `${weeks} weken`;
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

    console.log('Branded payment reminder email sent successfully:', data);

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
