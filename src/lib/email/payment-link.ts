'use server';

import { PaymentLinkEmail, paymentLinkSubject } from '@/emails/PaymentLinkEmail';

import { logEmailToDB, resend } from './client';
import { localizedAmount } from './localized-facts';
import { resolveEmailLanguage } from './recipient-language';

import type { EmailBranding } from '@/emails/EmailLayout';

interface SendBrandedPaymentLinkEmailParams {
  to: string;
  customerName: string;
  bookingNumber: string;
  tripName: string;
  amount: string; // Formatted currency string (Dutch)
  /** Card #703: the raw amount, so other languages can format it themselves. */
  amountValue?: number;
  paymentLink: string;
  branding: EmailBranding;
  bookingId?: string | null;
  organizationId?: string | null;
}

export const sendBrandedPaymentLinkEmail = async ({
  to,
  customerName,
  bookingNumber,
  tripName,
  amount,
  amountValue,
  paymentLink,
  branding,
  bookingId,
  organizationId,
}: SendBrandedPaymentLinkEmailParams) => {
  try {
    const language = await resolveEmailLanguage({
      organizationId: organizationId ?? null,
      email: to,
    });
    const subject = paymentLinkSubject(tripName, language);

    const data = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      replyTo: branding.companyEmail,
      subject,
      react: PaymentLinkEmail({
        customerName,
        bookingNumber,
        tripName,
        amount: localizedAmount(language, amount, amountValue),
        paymentLink,
        branding,
        language,
      }),
    });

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
