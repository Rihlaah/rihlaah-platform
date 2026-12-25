import 'server-only';

import {
  AccountActivationReminderEmail,
  activationReminderSubject,
} from '@/emails/AccountActivationReminderEmail';

import { logEmailToDB } from './client';
import { pilgrimNameFor, tripNameFor } from './localized-facts';
import { resolveEmailLanguage } from './recipient-language';
import { rihlaahFrom } from './rihlaah-sender';
import { sendEmail } from './send-email';

import type { EmailBranding } from '@/emails/EmailLayout';

interface SendBrandedActivationReminderParams {
  to: string;
  // `null` = unknown: the language of the mail writes the stand-in.
  firstName: string | null;
  tripName: string | null;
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
    const resolvedTripName = tripNameFor(language, tripName);
    const subject = activationReminderSubject({
      tripName: resolvedTripName,
      daysUntilTrip,
      language,
    });

    const data = await sendEmail(organizationId, {
      from: rihlaahFrom(branding.companyName),
      to: [to],
      replyTo: branding.companyEmail,
      subject,
      react: AccountActivationReminderEmail({
        firstName: pilgrimNameFor(language, firstName),
        tripName: resolvedTripName,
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
