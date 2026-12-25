'use server';

import {
  AccountActivationReminderEmail,
  activationReminderSubject,
} from '@/emails/AccountActivationReminderEmail';

import { brandingForApp } from './app-branding';
import { logEmailToDB } from './client';
import { pilgrimNameFor, tripNameFor } from './localized-facts';
import { resolveEmailLanguage } from './recipient-language';
import { sendEmail } from './send-email';

import type { EmailBranding } from '@/emails/EmailLayout';
import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { AppOfLogin } from '@/lib/types/app-of-login';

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
  /** Card #819: only for a login of another app than Rihlaah. */
  app?: AppOfLogin;
}

function logReminder({
  bookingId,
  organizationId,
  ...mail
}: {
  bookingId?: string | null;
  organizationId?: string | null;
  email: string;
  subject: string;
  locale: EnabledLocale;
}) {
  return logEmailToDB({
    ...mail,
    bookingId: bookingId || null,
    organizationId: organizationId || null,
    category: 'activation_reminder',
  });
}

export const sendBrandedActivationReminder = async ({
  to,
  firstName,
  tripName,
  loginLink,
  daysUntilTrip,
  branding: companyBranding,
  bookingId,
  organizationId,
  app,
}: SendBrandedActivationReminderParams) => {
  const branding = brandingForApp(companyBranding, app);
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
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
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
        app,
      }),
    });

    if (data && !data.error) {
      await logReminder({ bookingId, organizationId, email: to, subject, locale: language.locale });
    }

    return { success: true, data };
  } catch (error) {
    return { success: false, error };
  }
};
