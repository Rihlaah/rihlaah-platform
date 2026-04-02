'use server';

import { AccountActivationEmail } from '@/emails/AccountActivationEmail';

import { resend } from './client';

import type { EmailBranding } from '@/emails/EmailLayout';

interface SendBrandedGuideActivationEmailParams {
  to: string;
  firstName: string;
  activationLink: string;
  branding: EmailBranding;
}

export const sendBrandedGuideActivationEmail = async ({
  to,
  firstName,
  activationLink,
  branding,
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

    console.log('Branded guide activation email sent successfully:', data);
    return { success: true, data };
  } catch (error) {
    console.error('Failed to send branded guide activation email:', error);
    return { success: false, error };
  }
};
