import 'server-only';

import { RefundNoticeEmail, refundNoticeSubject } from '@/emails/RefundNoticeEmail';

import { logEmailToDB } from './client';
import { bookerNameFor } from './localized-facts';
import { resolveEmailLanguage } from './recipient-language';
import { rihlaahFrom } from './rihlaah-sender';
import { sendEmail } from './send-email';

import type { EmailBranding } from '@/emails/EmailLayout';

interface SendBrandedRefundNoticeEmailParams {
  to: string;
  // `null` = unknown: the language of the mail writes the stand-in.
  customerName: string | null;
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
    const data = await sendEmail(
      organizationId,
      {
        from: rihlaahFrom(branding.companyName),
        to: [to],
        replyTo: branding.companyEmail,
        subject,
        react: RefundNoticeEmail({
          customerName: bookerNameFor(language, params.customerName),
          bookingNumber,
          onlineAmount: params.onlineAmount,
          cashAmount: params.cashAmount,
          branding,
          language,
        }),
      },
      'refund_notice',
    );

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
