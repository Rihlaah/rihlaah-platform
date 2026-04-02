'use server';

import { GuideAddedEmail } from '@/emails/GuideAddedEmail';

import { resend } from './client';

import type { EmailBranding } from '@/emails/EmailLayout';

interface SendBrandedGuideAddedEmailParams {
  to: string;
  firstName: string;
  organizationName: string;
  branding: EmailBranding;
}

export const sendBrandedGuideAddedEmail = async ({
  to,
  firstName,
  organizationName,
  branding,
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

    console.log('Branded guide added email sent successfully:', data);
    return { success: true, data };
  } catch (error) {
    console.error('Failed to send branded guide added email:', error);
    return { success: false, error };
  }
};
