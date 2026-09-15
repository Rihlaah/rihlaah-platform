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
  updateLink?: string;
  variant?: 'alert' | 'reminder';
  linkExpiresText?: string;
}

function buildSubjectAndCategory(
  variant: 'alert' | 'reminder',
  tripName: string,
): { subject: string; category: string } {
  if (variant === 'reminder') {
    return {
      subject: `Herinnering: werk uw paspoortgegevens bij voor ${tripName}`,
      category: 'passport_update_reminder',
    };
  }
  return {
    subject: `Actie vereist: paspoort verloopt te vroeg voor ${tripName}`,
    category: 'passport_expiry_alert',
  };
}

export async function sendBrandedPassportExpiryAlert(
  params: SendBrandedPassportExpiryAlertParams,
): Promise<void> {
  const { to, tripName, branding, bookingId, organizationId, variant = 'alert' } = params;
  const { subject, category } = buildSubjectAndCategory(variant, tripName);

  try {
    const result = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      replyTo: branding.companyEmail,
      subject,
      react: PassportExpiryEmail(params),
    });

    if (result?.error) {
      return;
    }

    await logEmailToDB({
      email: to,
      subject,
      category,
      bookingId,
      organizationId,
    });
  } catch {
    // intentionally ignored
  }
}
