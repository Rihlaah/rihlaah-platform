'use server';

import { PaymentLinkEmail } from '@/emails/PaymentLinkEmail';

import { logEmailToDB, resend } from './client';

import type { EmailBranding } from '@/emails/EmailLayout';

interface SendBrandedPaymentLinkEmailParams {
  to: string;
  customerName: string;
  bookingNumber: string;
  tripName: string;
  amount: string; // Formatted currency string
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
  paymentLink,
  branding,
  bookingId,
  organizationId,
}: SendBrandedPaymentLinkEmailParams) => {
  try {
    const subject = `Betaallink voor je ${tripName} reis`;

    const data = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      replyTo: branding.companyEmail,
      subject,
      react: PaymentLinkEmail({
        customerName,
        bookingNumber,
        tripName,
        amount,
        paymentLink,
        branding,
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
      });
    }

    return { success: true, data };
  } catch (error) {
    console.error('Failed to send branded payment link email:', error);
    return { success: false, error };
  }
};
