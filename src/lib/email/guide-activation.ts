'use server';

import { AccountActivationEmail } from '@/emails/AccountActivationEmail';

import { logEmailToDB, resend } from './client';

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
    const subject = 'Activeer je Rihlaah account';

    const data = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      replyTo: branding.companyEmail,
      subject,
      react: AccountActivationEmail({
        firstName,
        tripName: undefined,
        activationLink,
        branding,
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
    });

    return { success: true, data };
  } catch (error) {
    return { success: false, error };
  }
};
