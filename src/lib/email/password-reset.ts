'use server';

import { PasswordResetEmail } from '@/emails/PasswordResetEmail';

import { logEmailToDB, resend } from './client';

import type { EmailBranding } from '@/emails/EmailLayout';

interface SendBrandedPasswordResetEmailParams {
  to: string;
  userName?: string;
  resetLink: string;
  branding: EmailBranding;
  organisationId?: string | null;
}

export const sendBrandedPasswordResetEmail = async ({
  to,
  userName,
  resetLink,
  branding,
  organisationId,
}: SendBrandedPasswordResetEmailParams) => {
  try {
    const data = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      replyTo: branding.companyEmail,
      subject: `Stel je wachtwoord opnieuw in`,
      react: PasswordResetEmail({
        userName,
        resetLink,
        branding,
      }),
    });

    console.log('Branded password reset email sent successfully:', data);

    if (data && !data.error) {
      await logEmailToDB({
        email: to,
        subject: 'Stel je wachtwoord opnieuw in',
        category: 'password_reset',
        organisationId: organisationId || null,
      });
    }

    return { success: true, data };
  } catch (error) {
    console.error('Failed to send branded password reset email:', error);
    return { success: false, error };
  }
};

interface SendPasswordResetEmailParams {
  to: string;
  firstName: string;
  resetLink: string;
  organisation: {
    name: string;
    email: string;
    phone?: string;
  };
}

export const sendPasswordResetEmail = async ({
  to,
  firstName,
  resetLink,
  organisation,
}: SendPasswordResetEmailParams) => {
  const branding: EmailBranding = {
    logoUrl: '',
    headerBackgroundColor: '#1F2937',
    buttonColor: '#2563EB',
    companyName: organisation.name,
    companyEmail: organisation.email,
    companyPhone: organisation.phone || '',
  };

  try {
    const data = await resend.emails.send({
      from: `${organisation.name} <bookings@mail.rihlaah.com>`,
      to: [to],
      replyTo: organisation.email,
      subject: `Stel je wachtwoord opnieuw in`,
      react: PasswordResetEmail({
        userName: firstName,
        resetLink,
        branding,
      }),
    });

    console.log('Password reset email sent successfully:', data);
    return { success: true, data };
  } catch (error) {
    console.error('Failed to send password reset email:', error);
    return { success: false, error };
  }
};
