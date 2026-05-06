'use server';

import { BookingCancellationEmail, type RefundDetails } from '@/emails/BookingCancellationEmail';

import { logEmailToDB, resend } from './client';

import type { EmailBranding } from '@/emails/EmailLayout';

interface SendBrandedBookingCancellationEmailParams {
  to: string;
  customerName: string;
  bookingNumber: string;
  refundDetails: RefundDetails;
  branding: EmailBranding;
  organizationId?: string | null;
}

export const sendBrandedBookingCancellationEmail = async ({
  to,
  customerName,
  bookingNumber,
  refundDetails,
  branding,
  organizationId,
}: SendBrandedBookingCancellationEmailParams) => {
  try {
    const subject = `Boeking ${bookingNumber} geannuleerd`;

    const data = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      replyTo: branding.companyEmail,
      subject,
      react: BookingCancellationEmail({
        customerName,
        bookingNumber,
        refundDetails,
        branding,
      }),
    });

    if (data && !data.error) {
      await logEmailToDB({
        bookingNumber,
        email: to,
        subject,
        category: 'cancellation',
        organizationId: organizationId || null,
      });
    }

    return { success: true, data };
  } catch (error) {
    console.error('Failed to send branded booking cancellation email:', error);
    return { success: false, error };
  }
};
