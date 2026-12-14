'use server';

import { PaymentReceiptEmail } from '@/emails/PaymentReceiptEmail';

import { resend } from './client';
import { paymentReceiptSubject } from './payment-email-subjects';
import { resolveEmailLanguage } from './recipient-language';

import type { EmailBranding } from '@/emails/EmailLayout';

interface SendBrandedPaymentReceiptParams {
  to: string;
  customerName: string;
  bookingNumber: string;
  tripName: string;
  paymentAmount: number;
  paymentMethod: string;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  paymentLink?: string;
  branding: EmailBranding;
  organizationId?: string | null;
}

export const sendBrandedPaymentReceipt = async ({
  to,
  customerName,
  bookingNumber,
  tripName,
  paymentAmount,
  paymentMethod,
  totalAmount,
  paidAmount,
  outstandingAmount,
  paymentLink,
  branding,
  organizationId,
}: SendBrandedPaymentReceiptParams) => {
  try {
    const language = await resolveEmailLanguage({
      organizationId: organizationId ?? null,
      email: to,
    });
    const subject = paymentReceiptSubject(bookingNumber, language);
    const data = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      replyTo: branding.companyEmail,
      subject,
      react: PaymentReceiptEmail({
        customerName,
        bookingNumber,
        tripName,
        paymentAmount,
        paymentMethod,
        totalAmount,
        paidAmount,
        outstandingAmount,
        paymentLink,
        branding,
        language,
      }),
    });

    // The caller logs the mail (internal-payment-receipt-service) with this subject and language.
    return { success: true, data, subject, locale: language.locale };
  } catch (error) {
    return { success: false, error };
  }
};
