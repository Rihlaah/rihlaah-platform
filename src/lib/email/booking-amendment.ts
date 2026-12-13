'use server';

import { BookingAmendmentEmail } from '@/emails/BookingAmendmentEmail';

import { logEmailToDB, resend } from './client';

import type { AmendmentCompletionBlock, AmendmentMoneyBlock } from '@/emails/BookingAmendmentEmail';
import type { EmailBranding } from '@/emails/EmailLayout';
import type { AmendmentDiff } from '@/lib/services/booking/amendment/amendment-snapshot-diff';

export interface AmendmentAttachment {
  filename: string;
  content: Buffer;
}

interface SendBrandedBookingAmendmentEmailParams {
  to: string;
  customerName: string;
  bookingId: string;
  bookingNumber: string;
  diff: AmendmentDiff;
  money: AmendmentMoneyBlock | null;
  completion: AmendmentCompletionBlock | null;
  attachments: AmendmentAttachment[];
  branding: EmailBranding;
  organizationId?: string | null;
}

export const sendBrandedBookingAmendmentEmail = async (
  params: SendBrandedBookingAmendmentEmailParams,
) => {
  const { to, bookingId, bookingNumber, attachments, branding, organizationId } = params;
  const subject = `Je boeking ${bookingNumber} is gewijzigd`;

  try {
    const data = await resend.emails.send({
      from: `${branding.companyName} <bookings@mail.rihlaah.com>`,
      to: [to],
      replyTo: branding.companyEmail,
      subject,
      react: BookingAmendmentEmail({
        customerName: params.customerName,
        bookingNumber,
        diff: params.diff,
        money: params.money,
        completion: params.completion,
        branding,
      }),
      ...(attachments.length > 0 ? { attachments } : {}),
    });

    if (data && !data.error) {
      await logEmailToDB({
        bookingId,
        bookingNumber,
        email: to,
        subject,
        category: 'booking_amendment',
        organizationId: organizationId || null,
      });
    }

    return { success: true, data };
  } catch (error) {
    return { success: false, error };
  }
};
