import 'server-only';

import {
  HajjRegistrationConfirmationEmail,
  type HajjRegistrationConfirmationEmailProps,
  hajjRegistrationSubject,
} from '@/emails/HajjRegistrationConfirmationEmail';

import { logEmailToDB } from './client';
import { resolveEmailLanguage } from './recipient-language';
import { sendEmail } from './send-email';

import type { ReactElement } from 'react';

// Card #683: the Hajj registration confirmation mail. Load-test recipients are suppressed by the shared
// Resend client; every sent mail is logged in mail_logs like the booking mails.

const SENDER_ADDRESS = 'bookings@mail.rihlaah.com';

export interface HajjMailResult {
  success: boolean;
}

async function sendAndLog(input: {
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

export async function sendHajjRegistrationConfirmation(input: {
  to: string;
  organizationId: string;
  props: HajjRegistrationConfirmationEmailProps;
}): Promise<HajjMailResult> {
  const { branding } = input.props;
  const language = await resolveEmailLanguage({
    organizationId: input.organizationId,
    email: input.to,
  });
  return sendAndLog({
    from: `${branding.companyName} <${SENDER_ADDRESS}>`,
    to: input.to,
    replyTo: branding.companyEmail || undefined,
    subject: hajjRegistrationSubject({ ...input.props, language }),
    react: HajjRegistrationConfirmationEmail({ ...input.props, language }),
    category: 'hajj_registration_confirmation',
    organizationId: input.organizationId,
    locale: language.locale,
  });
}
