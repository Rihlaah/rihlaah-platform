'use server';

import { GuideAddedEmail } from '@/emails/GuideAddedEmail';

import { logEmailToDB, resend } from './client';

import type { EmailBranding } from '@/emails/EmailLayout';

interface SendBrandedGuideAddedEmailParams {
  to: string;
  firstName: string;
  organizationName: string;
  branding: EmailBranding;
  organizationId?: string | null;
}

export const sendBrandedGuideAddedEmail = async ({
  to,
  firstName,
  organizationName,
  branding,
  organizationId,
}: SendBrandedGuideAddedEmailParams) => {
  try {
    const subject = `Je bent toegevoegd als begeleider bij ${organizationName}`;

    const data = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      replyTo: branding.companyEmail,
      subject,
      react: GuideAddedEmail({
        firstName,
        organizationName,
        branding,
      }),
    });

    if (data?.error) {
      return { success: false, error: data.error };
    }

    await logEmailToDB({
      email: to,
      subject,
      category: 'guide_added',
      organizationId: organizationId || null,
    });

    return { success: true, data };
  } catch (error) {
    return { success: false, error };
  }
};
