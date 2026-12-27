import 'server-only';

import {
  HajjPricesKnownEmail,
  type HajjPricesKnownEmailProps,
  hajjPricesKnownSubject,
} from '@/emails/HajjPricesKnownEmail';

import { resolveHajjMailLanguage } from './hajj-mail-language';
import { type HajjMailResult, sendAndLogHajjMail } from './hajj-mail-sender';
import { rihlaahFrom } from './rihlaah-sender';

/** Card #764: tells one subscriber that the prices of a season are known. */
export async function sendHajjPricesKnown(input: {
  to: string;
  organizationId: string;
  props: HajjPricesKnownEmailProps;
}): Promise<HajjMailResult> {
  const { branding, seasonLabel } = input.props;
  const language = await resolveHajjMailLanguage({
    organizationId: input.organizationId,
    email: input.to,
  });
  return sendAndLogHajjMail({
    from: rihlaahFrom(branding.companyName),
    to: input.to,
    replyTo: branding.companyEmail || undefined,
    subject: hajjPricesKnownSubject({ seasonLabel, language }),
    react: HajjPricesKnownEmail({ ...input.props, language }),
    category: 'hajj_prices_known',
    organizationId: input.organizationId,
    locale: language.locale,
  });
}
