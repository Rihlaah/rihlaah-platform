'use server';

import { RefundNoticeEmail, refundNoticeSubject } from '@/emails/RefundNoticeEmail';

import { logEmailToDB, resend } from './client';
import { resolveEmailLanguage } from './recipient-language';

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

  try {
    const language = await resolveEmailLanguage({
      organizationId: organizationId ?? null,
      email: to,
    });
    const subject = refundNoticeSubject(bookingNumber, language);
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
        language,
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
        locale: language.locale,
      });
    }

    return { success: true, data };
  } catch (error) {
    return { success: false, error };
  }
};
