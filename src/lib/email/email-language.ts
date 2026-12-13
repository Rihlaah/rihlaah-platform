import { createTranslator } from 'next-intl';

import { DEFAULT_TIME_ZONE } from '@/lib/i18n/format';
import { directionOf, type EnabledLocale, intlTagOf } from '@/lib/i18n/locale-registry';
import { loadMessages, type MessageTree } from '@/lib/i18n/messages/load-messages';
import dutchEmailMessages from '@/lib/i18n/messages/nl/email.json';

import type { Translate } from '@/lib/i18n/translate';
import type { ReactNode } from 'react';

// Card #703: the language an e-mail is written in. `translate` is scoped to
// the `email` namespace; `rich` fills tags such as <strong> with elements.
// Templates without a language stay Dutch, as they were before.

type RichValue = string | number | ((chunks: ReactNode) => ReactNode);

export interface EmailTranslate extends Translate {
  rich: (key: string, values: Record<string, RichValue>) => ReactNode;
}

export interface EmailLanguage {
  locale: EnabledLocale;
  translate: EmailTranslate;
}

function emailTranslator(locale: EnabledLocale, messages: MessageTree): EmailTranslate {
  const translate = createTranslator({
    locale: intlTagOf(locale),
    messages,
    namespace: 'email',
    timeZone: DEFAULT_TIME_ZONE,
  });
  // Keys are plain strings (no global AppConfig); the catalog test checks them.
  return translate as unknown as EmailTranslate;
}

export const DUTCH_EMAIL_LANGUAGE: EmailLanguage = {
  locale: 'nl',
  translate: emailTranslator('nl', { email: dutchEmailMessages }),
};

/** The language of one recipient, with English for keys the catalog lacks. */
export async function emailLanguageFor(locale: EnabledLocale): Promise<EmailLanguage> {
  return { locale, translate: emailTranslator(locale, await loadMessages(locale)) };
}

/** Whether the e-mail reads right-to-left. */
export function isRightToLeft({ locale }: EmailLanguage): boolean {
  return directionOf(locale) === 'rtl';
}
