'use server';

import { PaymentFailedEmail } from '@/emails/PaymentFailedEmail';

import { logEmailToDB, resend } from './client';
import { paymentFailedSubject } from './payment-email-subjects';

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

async function sendPaymentFailedMessage(params: SendBrandedPaymentFailedEmailParams) {
  return resend.emails.send({
    from: `${params.branding.companyName} <bookings@mail.rihlaah.com>`,
    to: [params.to],
    replyTo: params.branding.companyEmail,
    subject: paymentFailedSubject(params.bookingNumber),
    react: PaymentFailedEmail(params),
  });
}

// Logged with the real subject and the booking's organization (card #456).
export const sendBrandedPaymentFailedEmail = async (
  params: SendBrandedPaymentFailedEmailParams,
) => {
  try {
    const data = await sendPaymentFailedMessage(params);
    if (data.error) {
      return { success: false, error: data.error };
    }
    await logEmailToDB({
      bookingId: params.bookingId,
      organizationId: params.organizationId,
      email: params.to,
      subject: paymentFailedSubject(params.bookingNumber),
      category: 'payment_failed',
    });
    return { success: true, data };
  } catch (error) {
    return { success: false, error };
  }
};
