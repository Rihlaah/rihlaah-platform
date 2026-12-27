import 'server-only';

import { resolveEmailLanguage } from './recipient-language';

import type { EmailLanguage, EmailTranslate } from './email-language';
import type { RecipientLocaleQuery } from '@/lib/repositories/locale/recipient-locale-repository';

// Card #764: the Hajj mails say "je" in Dutch. Their own texts do so in the catalog; the layout they
// share with the booking mails says "u", so its two sentences are replaced here.

const LAYOUT_IN_JE: Readonly<Record<string, string>> = {
  'layout.help': 'Hulp nodig? We staan altijd voor je klaar!',
  'layout.notSpam':
    'Staat deze e-mail in je spam? Markeer hem als "Geen spam", zodat je onze volgende e-mails wel ontvangt.',
};

function withJeLayout(language: EmailLanguage): EmailLanguage {
  const { translate } = language;
  const inJe: EmailTranslate = Object.assign(
    (key: string, values?: Record<string, string | number>) =>
      LAYOUT_IN_JE[key] ?? translate(key, values),
    { rich: translate.rich },
  );
  return { ...language, translate: inJe };
}

/** The language of the recipient of a Hajj mail. */
export async function resolveHajjMailLanguage(
  query: RecipientLocaleQuery & { organizationId: string },
): Promise<EmailLanguage> {
  const language = await resolveEmailLanguage(query);
  return language.locale === 'nl' ? withJeLayout(language) : language;
}
