import 'server-only';

import {
  HajjRegistrationConfirmationEmail,
  type HajjRegistrationConfirmationEmailProps,
} from '@/emails/HajjRegistrationConfirmationEmail';
import {
  HajjRegistrationNotificationEmail,
  type HajjRegistrationNotificationEmailProps,
} from '@/emails/HajjRegistrationNotificationEmail';

import { logEmailToDB, resend } from './client';

import type { ReactElement } from 'react';

// Card #683: the two Hajj registration mails. Load-test recipients are suppressed by the shared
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
}): Promise<HajjMailResult> {
  try {
    const result = await resend.emails.send({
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
    });
    return { success: true };
  } catch (error) {
    console.error(`[hajj-mail] ${input.category} failed`, error);
    return { success: false };
  }
}

export function sendHajjRegistrationConfirmation(input: {
  to: string;
  organizationId: string;
  props: HajjRegistrationConfirmationEmailProps;
}): Promise<HajjMailResult> {
  const { branding } = input.props;
  return sendAndLog({
    from: `${branding.companyName} <${SENDER_ADDRESS}>`,
    to: input.to,
    replyTo: branding.companyEmail || undefined,
    subject: `Uw vooraanmelding voor ${input.props.seasonLabel} (${input.props.registrationNumber})`,
    react: HajjRegistrationConfirmationEmail(input.props),
    category: 'hajj_registration_confirmation',
    organizationId: input.organizationId,
  });
}

export function sendHajjRegistrationNotification(input: {
  to: string;
  organizationId: string;
  props: HajjRegistrationNotificationEmailProps;
}): Promise<HajjMailResult> {
  return sendAndLog({
    from: `Rihlaah <${SENDER_ADDRESS}>`,
    to: input.to,
    subject: `Nieuwe hadj-registratie ${input.props.registrationNumber}`,
    react: HajjRegistrationNotificationEmail(input.props),
    category: 'hajj_registration_notification',
    organizationId: input.organizationId,
  });
}
