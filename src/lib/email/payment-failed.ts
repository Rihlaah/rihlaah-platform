'use server';

import { PaymentFailedEmail } from '@/emails/PaymentFailedEmail';

import { logEmailToDB, resend } from './client';
import { paymentFailedSubject } from './payment-email-subjects';
import { resolveEmailLanguage } from './recipient-language';

import type { EmailLanguage } from './email-language';
import type { EmailBranding } from '@/emails/EmailLayout';

interface SendBrandedPaymentFailedEmailParams {
  to: string;
  customerName: string;
  bookingNumber: string;
  tripName: string;
  retryLink: string;
  branding: EmailBranding;
  bookingId: string;
  organizationId: string;
}

async function sendPaymentFailedMessage(
  params: SendBrandedPaymentFailedEmailParams,
  language: EmailLanguage,
) {
  return resend.emails.send({
    from: `${params.branding.companyName} <bookings@mail.rihlaah.com>`,
    to: [params.to],
    replyTo: params.branding.companyEmail,
    subject: paymentFailedSubject(params.bookingNumber, language),
    react: PaymentFailedEmail({ ...params, language }),
  });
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
