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
  ccOrganization?: boolean;
  organizationId?: string | null;
}

export const sendBrandedActivationEmail = async ({
  to,
  firstName,
  tripName,
  activationLink,
  branding,
  ccOrganization: _ccOrganization = true,
  organizationId,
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

    if (data?.error) {
      console.error('Resend rejected branded activation email:', data.error);
      return { success: false, error: data.error };
    }

    await logEmailToDB({
      email: to,
      subject,
      category: 'account_activation',
      organizationId: organizationId || null,
    });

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
  organization: {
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
  organization,
}: SendActivationEmailParams) => {
  const branding: EmailBranding = {
    logoUrl: '',
    headerBackgroundColor: '#1F2937',
    buttonColor: '#2563EB',
    companyName: organization.name,
    companyEmail: organization.email,
    companyPhone: organization.phone || '',
  };

  try {
    const data = await resend.emails.send({
      from: `${organization.name} <bookings@mail.rihlaah.com>`,
      to: [to],
      cc: [organization.email],
      replyTo: organization.email,
      subject: `Activeer je account voor ${tripName}`,
      react: AccountActivationEmail({
        firstName,
        tripName,
        activationLink,
        branding,
      }),
    });

    return { success: true, data };
  } catch (error) {
    console.error('Failed to send activation email:', error);
    return { success: false, error };
  }
};
