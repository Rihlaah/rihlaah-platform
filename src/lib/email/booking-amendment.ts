import 'server-only';

import { BookingAmendmentEmail, bookingAmendmentSubject } from '@/emails/BookingAmendmentEmail';

import { logEmailToDB } from './client';
import { type EmailLanguage } from './email-language';
import { bookerNameFor } from './localized-facts';
import { resolveEmailLanguage } from './recipient-language';
import { rihlaahFrom } from './rihlaah-sender';
import { sendEmail } from './send-email';

import type { AmendmentCompletionBlock, AmendmentMoneyBlock } from '@/emails/BookingAmendmentEmail';
import type { EmailBranding } from '@/emails/EmailLayout';
import type { AmendmentDiff } from '@/lib/services/booking/amendment/amendment-snapshot-diff';

export interface AmendmentAttachment {
  filename: string;
  content: Buffer;
}

interface SendBrandedBookingAmendmentEmailParams {
  to: string;
  // `null` = unknown: the language of the mail writes the stand-in.
  customerName: string | null;
  bookingId: string;
  bookingNumber: string;
  diff: AmendmentDiff;
  money: AmendmentMoneyBlock | null;
  completion: AmendmentCompletionBlock | null;
  attachments: AmendmentAttachment[];
  branding: EmailBranding;
  organizationId?: string | null;
  // Card #703: the language the diff was written in; asked for when absent.
  language?: EmailLanguage;
}

export const sendBrandedBookingAmendmentEmail = async (
  params: SendBrandedBookingAmendmentEmailParams,
) => {
  const { to, bookingId, bookingNumber, attachments, branding, organizationId } = params;

  try {
    const language =
      params.language ??
      (await resolveEmailLanguage({ organizationId: organizationId ?? null, email: to }));
    const subject = bookingAmendmentSubject(bookingNumber, language);
    const data = await sendEmail(
      organizationId,
      {
        from: rihlaahFrom(branding.companyName),
        to: [to],
        replyTo: branding.companyEmail,
        subject,
        react: BookingAmendmentEmail({
          customerName: bookerNameFor(language, params.customerName),
          bookingNumber,
          diff: params.diff,
          money: params.money,
          completion: params.completion,
          branding,
          language,
        }),
        ...(attachments.length > 0 ? { attachments } : {}),
      },
      'booking_amendment',
    );

    if (data && !data.error) {
      await logEmailToDB({
        bookingId,
        bookingNumber,
        email: to,
        subject,
        category: 'booking_amendment',
        organizationId: organizationId || null,
        locale: language.locale,
      });
    }

    return { success: true, data };
  } catch (error) {
    return { success: false, error };
  }
};
