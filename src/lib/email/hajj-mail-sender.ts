import 'server-only';

import { logEmailToDB } from './client';
import { sendEmail } from './send-email';

import type { ReactElement } from 'react';

// Cards #683 and #763: how every Hajj mail is sent and logged (mail_logs).

export const HAJJ_SENDER_ADDRESS = 'bookings@mail.rihlaah.com';

export interface HajjMailResult {
  success: boolean;
}

export async function sendAndLogHajjMail(input: {
  from: string;
  to: string;
  replyTo?: string;
  subject: string;
  react: ReactElement;
  category: string;
  organizationId: string;
  locale: string;
}): Promise<HajjMailResult> {
  try {
    const result = await sendEmail(input.organizationId, {
      from: input.from,
      to: [input.to],
      replyTo: input.replyTo,
      subject: input.subject,
      react: input.react,
    });
    if (result.error) {
      console.error(`[hajj-mail] ${input.category} refused by the mail provider`, result.error);
      return { success: false };
    }
    await logEmailToDB({
      email: input.to,
      subject: input.subject,
      category: input.category,
      organizationId: input.organizationId,
      locale: input.locale,
    });
    return { success: true };
  } catch (error) {
    console.error(`[hajj-mail] ${input.category} failed`, error);
    return { success: false };
  }
}
