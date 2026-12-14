'use server';

import {
  ProfileCompletionReminderEmail,
  profileReminderSubject,
} from '@/emails/ProfileCompletionReminderEmail';

import { logEmailToDB, resend } from './client';
import { resolveEmailLanguage } from './recipient-language';

import type { EmailBranding } from '@/emails/EmailLayout';

interface SendBrandedProfileReminderParams {
  to: string;
  customerName: string;
  bookingNumber: string;
  completionLink: string;
  expiresInHours: number;
  branding: EmailBranding;
  organizationId?: string | null;
}

export const sendBrandedProfileReminder = async ({
  to,
  customerName,
  bookingNumber,
  completionLink,
  expiresInHours,
  branding,
  organizationId,
}: SendBrandedProfileReminderParams) => {
  try {
    const language = await resolveEmailLanguage({
      organizationId: organizationId ?? null,
      email: to,
    });
    const subject = profileReminderSubject(expiresInHours, bookingNumber, language);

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
        language,
      }),
    });

    if (data && !data.error) {
      await logEmailToDB({
        bookingNumber,
        email: to,
        subject,
        category: 'profile_reminder',
        organizationId: organizationId || null,
        locale: language.locale,
      });
    }

    return { success: true, data };
  } catch (error) {
    return { success: false, error };
  }
};
