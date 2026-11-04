'use server';

import { PassportExpiryEmail } from '@/emails/PassportExpiryEmail';

import { logEmailToDB, resend } from './client';

import type { EmailBranding } from '@/emails/EmailLayout';

export interface SendBrandedPassportExpiryAlertParams {
  to: string;
  pilgrimName: string;
  /** Set when the mail goes to the main booker about a dependent pilgrim. */
  mainBookerName?: string | null;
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

function buildSubject(params: SendBrandedPassportExpiryAlertParams): string {
  const { tripName, pilgrimName, variant = 'alert' } = params;
  const isDependent = params.mainBookerName != null;
  if (variant === 'reminder') {
    return isDependent
      ? `Herinnering: werk de paspoortgegevens van ${pilgrimName} bij voor ${tripName}`
      : `Herinnering: werk uw paspoortgegevens bij voor ${tripName}`;
  }
  return isDependent
    ? `Actie vereist: paspoort van ${pilgrimName} verloopt te vroeg voor ${tripName}`
    : `Actie vereist: paspoort verloopt te vroeg voor ${tripName}`;
}

function buildCategory(variant: 'alert' | 'reminder'): string {
  return variant === 'reminder' ? 'passport_update_reminder' : 'passport_expiry_alert';
}

export async function sendBrandedPassportExpiryAlert(
  params: SendBrandedPassportExpiryAlertParams,
): Promise<void> {
  const { to, branding, bookingId, organizationId, variant = 'alert' } = params;
  const subject = buildSubject(params);
  const category = buildCategory(variant);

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
