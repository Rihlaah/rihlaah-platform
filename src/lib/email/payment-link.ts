import 'server-only';

import { PaymentLinkEmail, paymentLinkSubject } from '@/emails/PaymentLinkEmail';

import { logEmailToDB } from './client';
import { customerNameFor, localizedAmount, tripNameFor } from './localized-facts';
import { resolveEmailLanguage } from './recipient-language';
import { rihlaahFrom } from './rihlaah-sender';
import { sendEmail } from './send-email';

import type { EmailLanguage } from './email-language';
import type { EmailBranding } from '@/emails/EmailLayout';

interface SendBrandedPaymentLinkEmailParams {
  to: string;
  // `null` = unknown: the language of the mail writes the stand-in.
  customerName: string | null;
  bookingNumber: string;
  tripName: string | null;
  amount: string; // Formatted currency string (Dutch)
  /** Card #703: the raw amount, so other languages can format it themselves. */
  amountValue?: number;
  paymentLink: string;
  branding: EmailBranding;
  bookingId?: string | null;
  organizationId?: string | null;
}

function paymentLinkMessage(params: SendBrandedPaymentLinkEmailParams, language: EmailLanguage) {
  const { customerName, bookingNumber, amount, amountValue, paymentLink, branding } = params;
  return PaymentLinkEmail({
    customerName: customerNameFor(language, customerName),
    bookingNumber,
    tripName: tripNameFor(language, params.tripName),
    amount: localizedAmount(language, amount, amountValue),
    paymentLink,
    branding,
    language,
  });
}

export const sendBrandedPaymentLinkEmail = async (params: SendBrandedPaymentLinkEmailParams) => {
  const { to, bookingNumber, tripName, branding, bookingId, organizationId } = params;
  try {
    const language = await resolveEmailLanguage({
      organizationId: organizationId ?? null,
      email: to,
    });
    const subject = paymentLinkSubject(tripNameFor(language, tripName), language);

    const data = await sendEmail(
      organizationId,
      {
        from: rihlaahFrom(branding.companyName),
        to: [to],
        replyTo: branding.companyEmail,
        subject,
        react: paymentLinkMessage(params, language),
      },
      'payment_link',
    );

    if (data && !data.error) {
      await logEmailToDB({
        bookingId: bookingId || null,
        bookingNumber,
        email: to,
        subject,
        category: 'payment_link',
        organizationId: organizationId || null,
        locale: language.locale,
      });
    }

    return { success: true, data };
  } catch (error) {
    console.error('Failed to send branded payment link email:', error);
    return { success: false, error };
  }
};
