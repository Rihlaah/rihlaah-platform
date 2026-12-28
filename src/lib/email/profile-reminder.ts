import 'server-only';

import {
  ProfileCompletionReminderEmail,
  profileReminderSubject,
} from '@/emails/ProfileCompletionReminderEmail';

import { logEmailToDB } from './client';
import { resolveEmailLanguage } from './recipient-language';
import { rihlaahFrom } from './rihlaah-sender';
import { sendEmail } from './send-email';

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

    const data = await sendEmail(
      organizationId,
      {
        from: rihlaahFrom(branding.companyName),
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
      },
      'profile_reminder',
    );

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
