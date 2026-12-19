import 'server-only';

import {
  HajjProgressLinkEmail,
  type HajjProgressLinkEmailProps,
  hajjProgressLinkSubject,
} from '@/emails/HajjProgressLinkEmail';

import { HAJJ_SENDER_ADDRESS, type HajjMailResult, sendAndLogHajjMail } from './hajj-mail-sender';
import { resolveEmailLanguage } from './recipient-language';

/** Card #763: the link to continue the Hajj guide on another device, in the organization's branding. */
export async function sendHajjProgressLink(input: {
  to: string;
  organizationId: string;
  props: HajjProgressLinkEmailProps;
}): Promise<HajjMailResult> {
  const { branding, seasonLabel } = input.props;
  const language = await resolveEmailLanguage({
    organizationId: input.organizationId,
    email: input.to,
  });
  return sendAndLogHajjMail({
    from: `${branding.companyName} <${HAJJ_SENDER_ADDRESS}>`,
    to: input.to,
    replyTo: branding.companyEmail || undefined,
    subject: hajjProgressLinkSubject(seasonLabel, language),
    react: HajjProgressLinkEmail({ ...input.props, language }),
    category: 'hajj_progress_link',
    organizationId: input.organizationId,
    locale: language.locale,
  });
}
