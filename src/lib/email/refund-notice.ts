'use server';

import { RefundNoticeEmail } from '@/emails/RefundNoticeEmail';

import { logEmailToDB, resend } from './client';

import type { EmailBranding } from '@/emails/EmailLayout';

interface SendBrandedRefundNoticeEmailParams {
  to: string;
  customerName: string;
  bookingId: string;
  bookingNumber: string;
  onlineAmount: number;
  cashAmount: number;
  branding: EmailBranding;
  organizationId?: string | null;
}

export const sendBrandedRefundNoticeEmail = async (params: SendBrandedRefundNoticeEmailParams) => {
  const { to, bookingId, bookingNumber, branding, organizationId } = params;
  const subject = `Terugbetaling voor je boeking ${bookingNumber}`;

  try {
    const data = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      replyTo: branding.companyEmail,
      subject,
      react: RefundNoticeEmail({
        customerName: params.customerName,
        bookingNumber,
        onlineAmount: params.onlineAmount,
        cashAmount: params.cashAmount,
        branding,
      }),
    });

    if (data && !data.error) {
      await logEmailToDB({
        bookingId,
        bookingNumber,
        email: to,
        subject,
        category: 'refund_notice',
        organizationId: organizationId || null,
      });
    }

    return { success: true, data };
  } catch (error) {
    return { success: false, error };
  }
};
