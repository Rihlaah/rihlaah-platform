import 'server-only';

import {
  HajjPackageRequestEmail,
  type HajjPackageRequestEmailProps,
  hajjPackageRequestSubject,
} from '@/emails/HajjPackageRequestEmail';

import { resolveHajjMailLanguage } from './hajj-mail-language';
import { type HajjMailResult, sendAndLogHajjMail } from './hajj-mail-sender';
import { rihlaahFrom } from './rihlaah-sender';

import type { EmailLanguage } from './email-language';

// Cards #769 and #830: the mails that ask for the package and for the details, and their reminders, in the organisation's branding
// and the recipient's language. The link in `props` holds an access token: it goes into the mail
// only, never into a log.

const CATEGORIES = {
  package_check: { request: 'hajj_package_request', reminder: 'hajj_package_reminder' },
  details: { request: 'hajj_details_request', reminder: 'hajj_details_reminder' },
} as const;

export async function sendHajjPackageRequest(input: {
  to: string;
  organizationId: string;
  props: Omit<HajjPackageRequestEmailProps, 'missing'>;
  /** Card #764: writes what is still missing, in the language of the recipient. */
  missing?: (language: EmailLanguage) => string[];
}): Promise<HajjMailResult> {
  const { branding, step, reminder } = input.props;
  const language = await resolveHajjMailLanguage({
    organizationId: input.organizationId,
    email: input.to,
  });
  const props = { ...input.props, missing: input.missing?.(language) };
  return sendAndLogHajjMail({
    from: rihlaahFrom(branding.companyName),
    to: input.to,
    replyTo: branding.companyEmail || undefined,
    subject: hajjPackageRequestSubject({ ...props, language }),
    react: HajjPackageRequestEmail({ ...props, language }),
    category: CATEGORIES[step][reminder ? 'reminder' : 'request'],
    organizationId: input.organizationId,
    locale: language.locale,
  });
}
