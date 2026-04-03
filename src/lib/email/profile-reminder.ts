'use server';

import { ProfileCompletionReminderEmail } from '@/emails/ProfileCompletionReminderEmail';

import { logEmailToDB, resend } from './client';

import type { EmailBranding } from '@/emails/EmailLayout';

const URGENT_THRESHOLD_HOURS = 24;
const WARNING_THRESHOLD_HOURS = 48;

function determineProfileReminderSubject(expiresInHours: number, bookingNumber: string): string {
  if (expiresInHours < URGENT_THRESHOLD_HOURS) {
    return `Urgent: We hebben je gegevens nodig voor je boeking!`;
  }
  if (expiresInHours < WARNING_THRESHOLD_HOURS) {
    return `Actie vereist: Link verloopt binnen 2 dagen`;
  }
  return `Herinnering: We hebben je gegevens nodig voor boeking ${bookingNumber}`;
}

interface SendBrandedProfileReminderParams {
  to: string;
  customerName: string;
  bookingNumber: string;
  completionLink: string;
  expiresInHours: number;
  branding: EmailBranding;
  organisationId?: string | null;
}

export const sendBrandedProfileReminder = async ({
  to,
  customerName,
  bookingNumber,
  completionLink,
  expiresInHours,
  branding,
  organisationId,
}: SendBrandedProfileReminderParams) => {
  try {
    const subject = determineProfileReminderSubject(expiresInHours, bookingNumber);

    const data = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      replyTo: branding.companyEmail,
      subject,
      react: ProfileCompletionReminderEmail({
        customerName,
        bookingNumber,
        completionLink,
        expiresInHours,
        branding,
      }),
    });

    if (data && !data.error) {
      await logEmailToDB({
        bookingNumber,
        email: to,
        subject,
        category: 'profile_reminder',
        organisationId: organisationId || null,
      });
    }

    return { success: true, data };
  } catch (error) {
    console.error('Failed to send branded profile reminder email:', error);
    return { success: false, error };
  }
};
