import 'server-only';

import { PassportExpiryEmail, passportExpirySubject } from '@/emails/PassportExpiryEmail';

import { logEmailToDB } from './client';
import { localizedLinkExpiry } from './link-expiry';
import { localizedDate, tripNameFor } from './localized-facts';
import { resolveEmailLanguage } from './recipient-language';
import { rihlaahFrom } from './rihlaah-sender';
import { sendEmail } from './send-email';

import type { EmailLanguage } from './email-language';
import type { EmailBranding } from '@/emails/EmailLayout';

export interface SendBrandedPassportExpiryAlertParams {
  to: string;
  pilgrimName: string;
  /** Set when the mail goes to the main booker about a dependent pilgrim. */
  mainBookerName?: string | null;
  // `null` = unknown: the language of the mail writes the stand-in.
  tripName: string | null;
  passportExpiryDate: string;
  requiredExpiryDate: string;
  // Card #703: the raw dates behind the Dutch texts above (null = no date known).
  passportExpiryDateValue?: string | null;
  requiredExpiryDateValue?: string | null;
  branding: EmailBranding;
  bookingId?: string | null;
  organizationId?: string | null;
  updateLink?: string;
  variant?: 'alert' | 'reminder';
  linkExpiresText?: string;
  /** The moment the link expires, behind `linkExpiresText`. */
  linkExpiresAtValue?: string;
}

function buildCategory(variant: 'alert' | 'reminder'): string {
  return variant === 'reminder' ? 'passport_update_reminder' : 'passport_expiry_alert';
}

function localizedProps(params: SendBrandedPassportExpiryAlertParams, language: EmailLanguage) {
  return {
    ...params,
    tripName: tripNameFor(language, params.tripName),
    passportExpiryDate: localizedDate(
      language,
      params.passportExpiryDate,
      params.passportExpiryDateValue,
    ),
    requiredExpiryDate: localizedDate(
      language,
      params.requiredExpiryDate,
      params.requiredExpiryDateValue,
    ),
    linkExpiresText: localizedLinkExpiry({
      language,
      dutchText: params.linkExpiresText,
      expiresAt: params.linkExpiresAtValue,
    }),
    language,
  };
}

export async function sendBrandedPassportExpiryAlert(
  params: SendBrandedPassportExpiryAlertParams,
): Promise<void> {
  const { to, branding, bookingId, organizationId, variant = 'alert' } = params;
  const category = buildCategory(variant);

  try {
    const language = await resolveEmailLanguage({
      organizationId: organizationId ?? null,
      email: to,
    });
    const subject = passportExpirySubject({
      variant,
      tripName: tripNameFor(language, params.tripName),
      dependentName: params.mainBookerName == null ? undefined : params.pilgrimName,
      language,
    });

    const result = await sendEmail(
      organizationId,
      {
        from: rihlaahFrom(branding.companyName),
        to: [to],
        replyTo: branding.companyEmail,
        subject,
        react: PassportExpiryEmail(localizedProps(params, language)),
      },
      category,
    );

    if (result?.error) {
      return;
    }

    await logEmailToDB({
      email: to,
      subject,
      category,
      bookingId,
      organizationId,
      locale: language.locale,
    });
  } catch {
    // intentionally ignored
  }
}
