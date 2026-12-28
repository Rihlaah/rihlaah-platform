import 'server-only';

import { PaymentFailedEmail } from '@/emails/PaymentFailedEmail';

import { logEmailToDB } from './client';
import { customerNameFor, tripNameFor } from './localized-facts';
import { paymentFailedSubject } from './payment-email-subjects';
import { resolveEmailLanguage } from './recipient-language';
import { rihlaahFrom } from './rihlaah-sender';
import { sendEmail } from './send-email';

import type { EmailLanguage } from './email-language';
import type { EmailBranding } from '@/emails/EmailLayout';

interface SendBrandedPaymentFailedEmailParams {
  to: string;
  // `null` = unknown: the language of the mail writes the stand-in.
  customerName: string | null;
  bookingNumber: string;
  tripName: string | null;
  retryLink: string;
  branding: EmailBranding;
  bookingId: string;
  organizationId: string;
}

async function sendPaymentFailedMessage(
  params: SendBrandedPaymentFailedEmailParams,
  language: EmailLanguage,
) {
  return sendEmail(
    params.organizationId,
    {
      from: rihlaahFrom(params.branding.companyName),
      to: [params.to],
      replyTo: params.branding.companyEmail,
      subject: paymentFailedSubject(params.bookingNumber, language),
      react: PaymentFailedEmail({
        ...params,
        customerName: customerNameFor(language, params.customerName),
        tripName: tripNameFor(language, params.tripName),
        language,
      }),
    },
    'payment_failed',
  );
}

// Logged with the real subject and the booking's organization (card #456).
export const sendBrandedPaymentFailedEmail = async (
  params: SendBrandedPaymentFailedEmailParams,
) => {
  try {
    const language = await resolveEmailLanguage({
      organizationId: params.organizationId,
      email: params.to,
    });
    const data = await sendPaymentFailedMessage(params, language);
    if (data.error) {
      return { success: false, error: data.error };
    }
    await logEmailToDB({
      bookingId: params.bookingId,
      organizationId: params.organizationId,
      email: params.to,
      subject: paymentFailedSubject(params.bookingNumber, language),
      category: 'payment_failed',
      locale: language.locale,
    });
    return { success: true, data };
  } catch (error) {
    return { success: false, error };
  }
};
