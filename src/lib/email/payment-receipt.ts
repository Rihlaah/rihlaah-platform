'use server';

import { PaymentReceiptEmail } from '@/emails/PaymentReceiptEmail';

import { resend } from './client';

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
}: SendBrandedPaymentReceiptParams) => {
  try {
    const data = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      replyTo: branding.companyEmail,
      subject: `Betaling ontvangen voor boeking ${bookingNumber}`,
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
      }),
    });

    console.log('Branded payment receipt email sent successfully:', data);
    return { success: true, data };
  } catch (error) {
    console.error('Failed to send branded payment receipt email:', error);
    return { success: false, error };
  }
};
