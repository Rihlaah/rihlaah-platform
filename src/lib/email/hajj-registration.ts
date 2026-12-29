import 'server-only';

import {
  HajjRegistrationConfirmationEmail,
  type HajjRegistrationConfirmationEmailProps,
  hajjRegistrationSubject,
} from '@/emails/HajjRegistrationConfirmationEmail';

import { resolveHajjMailLanguage } from './hajj-mail-language';
import { type HajjMailResult, sendAndLogHajjMail } from './hajj-mail-sender';
import { rihlaahFrom } from './rihlaah-sender';

// Card #683: the Hajj registration confirmation mail. Load-test recipients are suppressed by the shared
// Resend client; every sent mail is logged in mail_logs like the booking mails.

export async function sendHajjRegistrationConfirmation(input: {
  to: string;
  organizationId: string;
  props: HajjRegistrationConfirmationEmailProps;
}): Promise<HajjMailResult> {
  const { branding } = input.props;
  const language = await resolveHajjMailLanguage({
    organizationId: input.organizationId,
    email: input.to,
  });
  return sendAndLogHajjMail({
    from: rihlaahFrom(branding.companyName),
    to: input.to,
    replyTo: branding.companyEmail || undefined,
    subject: hajjRegistrationSubject({ ...input.props, language }),
    react: HajjRegistrationConfirmationEmail({ ...input.props, language }),
    category: 'hajj_registration_confirmation',
    organizationId: input.organizationId,
    locale: language.locale,
  });
}
