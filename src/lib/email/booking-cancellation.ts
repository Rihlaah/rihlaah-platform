import 'server-only';

import {
  BookingCancellationEmail,
  bookingCancellationSubject,
  type RefundDetails,
} from '@/emails/BookingCancellationEmail';

import { logEmailToDB } from './client';
import { bookerNameFor } from './localized-facts';
import { resolveEmailLanguage } from './recipient-language';
import { rihlaahFrom } from './rihlaah-sender';
import { sendEmail } from './send-email';

import type { EmailBranding } from '@/emails/EmailLayout';

interface SendBrandedBookingCancellationEmailParams {
  to: string;
  // `null` = unknown: the language of the mail writes the stand-in.
  customerName: string | null;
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
    const language = await resolveEmailLanguage({
      organizationId: organizationId ?? null,
      email: to,
    });
    const subject = bookingCancellationSubject(bookingNumber, language);

    const data = await sendEmail(
      organizationId,
      {
        from: rihlaahFrom(branding.companyName),
        to: [to],
        replyTo: branding.companyEmail,
        subject,
        react: BookingCancellationEmail({
          customerName: bookerNameFor(language, customerName),
          bookingNumber,
          refundDetails,
          branding,
          language,
        }),
      },
      'cancellation',
    );

    if (data && !data.error) {
      await logEmailToDB({
        bookingNumber,
        email: to,
        subject,
        category: 'cancellation',
        organizationId: organizationId || null,
        locale: language.locale,
      });
    }

    return { success: true, data };
  } catch (error) {
    return { success: false, error };
  }
};
