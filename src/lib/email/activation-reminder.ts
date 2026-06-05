'use server';

import { AccountActivationReminderEmail } from '@/emails/AccountActivationReminderEmail';

import { logEmailToDB, resend } from './client';

import type { EmailBranding } from '@/emails/EmailLayout';

interface SendBrandedActivationReminderParams {
  to: string;
  firstName: string;
  tripName: string;
  loginLink: string;
  daysUntilTrip: number;
  branding: EmailBranding;
  bookingId?: string | null;
  organizationId?: string | null;
}

export const sendBrandedActivationReminder = async ({
  to,
  firstName,
  tripName,
  loginLink,
  daysUntilTrip,
  branding,
  bookingId,
  organizationId,
}: SendBrandedActivationReminderParams) => {
  try {
    const subject =
      daysUntilTrip <= 1
        ? `Log in voor je ${tripName} reis — je vertrekt ${daysUntilTrip === 0 ? 'vandaag' : 'morgen'}!`
        : `Log in voor je ${tripName} reis — nog ${daysUntilTrip} dagen`;

    const data = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      replyTo: branding.companyEmail,
      subject,
      react: AccountActivationReminderEmail({
        firstName,
        tripName,
        loginLink,
        daysUntilTrip,
        branding,
      }),
    });

    if (data && !data.error) {
      await logEmailToDB({
        bookingId: bookingId || null,
        email: to,
        subject,
        category: 'activation_reminder',
        organizationId: organizationId || null,
      });
    }

    return { success: true, data };
  } catch (error) {
    console.error('Failed to send branded activation reminder email:', error);
    return { success: false, error };
  }
};
