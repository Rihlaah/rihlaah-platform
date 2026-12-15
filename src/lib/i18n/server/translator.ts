import 'server-only';

import { createTranslator } from 'next-intl';

import { DEFAULT_TIME_ZONE } from '@/lib/i18n/format';
import { type EnabledLocale, intlTagOf } from '@/lib/i18n/locale-registry';
import { loadMessages } from '@/lib/i18n/messages/load-messages';

import { resolveRequestAppLocale } from './request-app-locale';

import type { Translate } from '@/lib/i18n/translate';

// Card #703: the translator for code outside React rendering: route handlers,
// services and e-mails. Server components use getTranslations from
// next-intl/server; both read the same catalogs. The Intl tag keeps Arabic on
// Western digits and the Gregorian calendar for ICU numbers and dates.

export type ServerTranslator = Translate;

/** A translator for a known language, e.g. an e-mail recipient's. */
export async function translatorFor(
  locale: EnabledLocale,
  namespace?: string,
): Promise<ServerTranslator> {
  const translate = createTranslator({
    locale: intlTagOf(locale),
    messages: await loadMessages(locale),
    namespace,
    timeZone: DEFAULT_TIME_ZONE,
  });
  // The catalogs are not typed per key (no global AppConfig); the catalog test
  // checks keys and placeholders instead, so keys are plain strings here.
  return translate as unknown as ServerTranslator;
}

/** A translator in the language of the current request (cookie, browser). */
export async function getRequestTranslator(namespace?: string): Promise<ServerTranslator> {
  return translatorFor(await resolveRequestAppLocale(), namespace);
}
