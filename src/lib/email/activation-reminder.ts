'use server';

import {
  AccountActivationReminderEmail,
  activationReminderSubject,
} from '@/emails/AccountActivationReminderEmail';

import { logEmailToDB, resend } from './client';
import { resolveEmailLanguage } from './recipient-language';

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
    const language = await resolveEmailLanguage({
      organizationId: organizationId ?? null,
      email: to,
    });
    const subject = activationReminderSubject({ tripName, daysUntilTrip, language });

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
        language,
      }),
    });

    if (data && !data.error) {
      await logEmailToDB({
        bookingId: bookingId || null,
        email: to,
        subject,
        category: 'activation_reminder',
        organizationId: organizationId || null,
        locale: language.locale,
      });
    }

    return { success: true, data };
  } catch (error) {
    return { success: false, error };
  }
};
