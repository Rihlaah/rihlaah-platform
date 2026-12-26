import 'server-only';

import {
  HajjAllocationEmail,
  type HajjAllocationEmailProps,
  hajjAllocationSubject,
} from '@/emails/HajjAllocationEmail';

import { resolveHajjMailLanguage } from './hajj-mail-language';
import { type HajjMailResult, sendAndLogHajjMail } from './hajj-mail-sender';
import { rihlaahFrom } from './rihlaah-sender';

// Card #772: the "ingedeeld" mail, in the organisation's branding and the recipient's language.

export async function sendHajjAllocation(input: {
  to: string;
  organizationId: string;
  props: HajjAllocationEmailProps;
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
    subject: hajjAllocationSubject({ tripName: input.props.tripName, language }),
    react: HajjAllocationEmail({ ...input.props, language }),
    category: 'hajj_allocation',
    organizationId: input.organizationId,
    locale: language.locale,
  });
}
