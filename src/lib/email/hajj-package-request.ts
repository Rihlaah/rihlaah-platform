import 'server-only';

import {
  HajjPackageRequestEmail,
  type HajjPackageRequestEmailProps,
  hajjPackageRequestSubject,
} from '@/emails/HajjPackageRequestEmail';

import { resolveHajjMailLanguage } from './hajj-mail-language';
import { HAJJ_SENDER_ADDRESS, type HajjMailResult, sendAndLogHajjMail } from './hajj-mail-sender';

// Card #769: the "pakketgegevens doorgeven" mail and its reminder, in the organisation's branding
// and the recipient's language. The link in `props` holds an access token: it goes into the mail
// only, never into a log.

export async function sendHajjPackageRequest(input: {
  to: string;
  organizationId: string;
  props: HajjPackageRequestEmailProps;
}): Promise<HajjMailResult> {
  const { branding } = input.props;
  const language = await resolveHajjMailLanguage({
    organizationId: input.organizationId,
    email: input.to,
  });
  return sendAndLogHajjMail({
    from: `${branding.companyName} <${HAJJ_SENDER_ADDRESS}>`,
    to: input.to,
    replyTo: branding.companyEmail || undefined,
    subject: hajjPackageRequestSubject({ ...input.props, language }),
    react: HajjPackageRequestEmail({ ...input.props, language }),
    category: input.props.reminder ? 'hajj_package_reminder' : 'hajj_package_request',
    organizationId: input.organizationId,
    locale: language.locale,
  });
}
