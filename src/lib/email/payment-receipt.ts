import 'server-only';

import { PaymentReceiptEmail } from '@/emails/PaymentReceiptEmail';

import { customerNameFor, tripNameFor } from './localized-facts';
import { paymentReceiptSubject } from './payment-email-subjects';
import { resolveEmailLanguage } from './recipient-language';
import { rihlaahFrom } from './rihlaah-sender';
import { sendEmail } from './send-email';

import type { EmailBranding } from '@/emails/EmailLayout';

interface SendBrandedPaymentReceiptParams {
  to: string;
  // `null` = unknown: the language of the mail writes the stand-in.
  customerName: string | null;
  bookingNumber: string;
  tripName: string | null;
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
    const data = await sendEmail(
      organizationId,
      {
        from: rihlaahFrom(branding.companyName),
        to: [to],
        replyTo: branding.companyEmail,
        subject,
        react: PaymentReceiptEmail({
          customerName: customerNameFor(language, customerName),
          bookingNumber,
          tripName: tripNameFor(language, tripName),
          paymentAmount,
          paymentMethod,
          totalAmount,
          paidAmount,
          outstandingAmount,
          paymentLink,
          branding,
          language,
        }),
      },
      'payment_receipt',
    );

    // The caller logs the mail (internal-payment-receipt-service) with this subject and language.
    return { success: true, data, subject, locale: language.locale };
  } catch (error) {
    return { success: false, error };
  }
};
