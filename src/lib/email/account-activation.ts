'use server';

import { AccountActivationEmail } from '@/emails/AccountActivationEmail';

import { logEmailToDB, resend } from './client';

import type { EmailBranding } from '@/emails/EmailLayout';

interface SendBrandedActivationEmailParams {
  to: string;
  firstName: string;
  tripName?: string;
  activationLink: string;
  branding: EmailBranding;
  ccOrganisation?: boolean;
  organisationId?: string | null;
}

export const sendBrandedActivationEmail = async ({
  to,
  firstName,
  tripName,
  activationLink,
  branding,
  ccOrganisation: _ccOrganisation = true,
  organisationId,
}: SendBrandedActivationEmailParams) => {
  try {
    const subject = tripName
      ? `Activeer je account voor ${tripName}`
      : 'Activeer je Rihlaah account';

    const data = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      replyTo: branding.companyEmail,
      subject,
      react: AccountActivationEmail({
        firstName,
        tripName,
        activationLink,
        branding,
      }),
    });

    console.log('Branded activation email sent successfully:', data);

    if (data && !data.error) {
      await logEmailToDB({
        email: to,
        subject,
        category: 'account_activation',
        organisationId: organisationId || null,
      });
    }

    return { success: true, data };
  } catch (error) {
    console.error('Failed to send branded activation email:', error);
    return { success: false, error };
  }
};

interface SendActivationEmailParams {
  to: string;
  firstName: string;
  tripName: string;
  activationLink: string;
  organisation: {
    name: string;
    email: string;
    phone?: string;
  };
}

export const sendActivationEmail = async ({
  to,
  firstName,
  tripName,
  activationLink,
  organisation,
}: SendActivationEmailParams) => {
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
      cc: [organisation.email],
      replyTo: organisation.email,
      subject: `Activeer je account voor ${tripName}`,
      react: AccountActivationEmail({
        firstName,
        tripName,
        activationLink,
        branding,
      }),
    });

    console.log('Activation email sent successfully:', data);
    return { success: true, data };
  } catch (error) {
    console.error('Failed to send activation email:', error);
    return { success: false, error };
  }
};
