'use server';

import { PaymentReminderEmail } from '@/emails/PaymentReminderEmail';

import { logEmailToDB, resend } from './client';
import { calculateTimeUntilTrip } from './time-until-trip';

import type { EmailBranding } from '@/emails/EmailLayout';

interface SendBrandedPaymentReminderParams {
  to: string;
  customerName: string;
  bookingNumber: string;
  tripName: string;
  startDate: string;
  startDateIso?: string;
  outstandingBalance: string;
  paymentLink?: string;
  deadline?: string;
  branding: EmailBranding;
  organizationId?: string | null;
}

export const sendBrandedPaymentReminder = async ({
  to,
  customerName,
  bookingNumber,
  tripName,
  startDate,
  startDateIso,
  outstandingBalance,
  paymentLink,
  deadline = '48 uur',
  branding,
  organizationId,
}: SendBrandedPaymentReminderParams) => {
  try {
    const timeUntilTrip = calculateTimeUntilTrip(startDateIso ?? startDate);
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
        startDateIso,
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
        organizationId: organizationId || null,
      });
    }

    return { success: true, data };
  } catch (error) {
    return { success: false, error };
  }
};
