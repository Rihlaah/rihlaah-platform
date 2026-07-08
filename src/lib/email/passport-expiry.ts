'use server';

import { PassportExpiryEmail } from '@/emails/PassportExpiryEmail';

import { logEmailToDB, resend } from './client';

import type { EmailBranding } from '@/emails/EmailLayout';

export interface SendBrandedPassportExpiryAlertParams {
  to: string;
  pilgrimName: string;
  tripName: string;
  passportExpiryDate: string;
  requiredExpiryDate: string;
  branding: EmailBranding;
  bookingId?: string | null;
  organizationId?: string | null;
}

export async function sendBrandedPassportExpiryAlert(
  params: SendBrandedPassportExpiryAlertParams,
): Promise<void> {
  const { to, tripName, branding, bookingId, organizationId } = params;
  const subject = `Actie vereist: paspoort verloopt te vroeg voor ${tripName}`;

  try {
    const result = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      replyTo: branding.companyEmail,
      subject,
      react: PassportExpiryEmail(params),
    });

    if (result?.error) {
      console.error('[PassportExpiryAlert] Resend rejected email:', result.error);
      return;
    }

    await logEmailToDB({
      email: to,
      subject,
      category: 'passport_expiry_alert',
      bookingId,
      organizationId,
    });
  } catch (error) {
    console.error('[PassportExpiryAlert] Failed to send email:', error);
  }
}
