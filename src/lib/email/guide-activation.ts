'use server';

import { AccountActivationEmail, accountActivationSubject } from '@/emails/AccountActivationEmail';

import { logEmailToDB } from './client';
import { resolveEmailLanguage } from './recipient-language';
import { sendEmail } from './send-email';

import type { EmailBranding } from '@/emails/EmailLayout';

interface SendBrandedGuideActivationEmailParams {
  to: string;
  firstName: string;
  activationLink: string;
  branding: EmailBranding;
  organizationId?: string | null;
}

export const sendBrandedGuideActivationEmail = async ({
  to,
  firstName,
  activationLink,
  branding,
  organizationId,
}: SendBrandedGuideActivationEmailParams) => {
  try {
    const language = await resolveEmailLanguage({
      organizationId: organizationId ?? null,
      email: to,
    });
    const subject = accountActivationSubject(undefined, language);

    const data = await sendEmail(organizationId, {
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      replyTo: branding.companyEmail,
      subject,
      react: AccountActivationEmail({
        firstName,
        tripName: undefined,
        activationLink,
        branding,
        language,
      }),
    });

    if (data?.error) {
      return { success: false, error: data.error };
    }

    await logEmailToDB({
      email: to,
      subject,
      category: 'guide_activation',
      organizationId: organizationId || null,
      locale: language.locale,
    });

    return { success: true, data };
  } catch (error) {
    return { success: false, error };
  }
};
