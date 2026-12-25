import 'server-only';

import { findHajjOrganizationSettings } from '@/lib/repositories/hajj-season-repository';
import { isCelebrityHajjTemplate } from '@/lib/utils/checkout-templates';

import { informalHajjMailCopyOf } from './hajj-informal-copy';
import { resolveEmailLanguage } from './recipient-language';

import type { EmailLanguage, EmailTranslate } from './email-language';
import type { RecipientLocaleQuery } from '@/lib/repositories/locale/recipient-locale-repository';

const INFORMAL_LOCALE = 'nl';

/** The rule of the Hajj pages (HajjPageShell). A failed lookup never holds up the mail. */
async function speaksInformally(organizationId: string): Promise<boolean> {
  try {
    const settings = await findHajjOrganizationSettings(organizationId);
    return isCelebrityHajjTemplate(settings?.checkout_template);
  } catch (error) {
    console.error('[hajj-mail] the template of the organization is unknown', error);
    return false;
  }
}

function withInformalCopy(language: EmailLanguage): EmailLanguage {
  const { translate } = language;
  const informal: EmailTranslate = Object.assign(
    (key: string, values?: Record<string, string | number>) =>
      informalHajjMailCopyOf(key, values) ?? translate(key, values),
    { rich: translate.rich },
  );
  return { ...language, translate: informal };
}

/** The language of the recipient; in Dutch with the voice of the organisation's Hajj page. */
export async function resolveHajjMailLanguage(
  query: RecipientLocaleQuery & { organizationId: string },
): Promise<EmailLanguage> {
  const language = await resolveEmailLanguage(query);
  const isInformal =
    language.locale === INFORMAL_LOCALE && (await speaksInformally(query.organizationId));
  return isInformal ? withInformalCopy(language) : language;
}
