import { createTranslator } from 'next-intl';

import { DEFAULT_TIME_ZONE } from '@/lib/i18n/format';
import { directionOf, type EnabledLocale, intlTagOf } from '@/lib/i18n/locale-registry';
import { loadMessages, type MessageTree } from '@/lib/i18n/messages/load-messages';
import dutchBookingMessages from '@/lib/i18n/messages/nl/bookings.json';
import dutchEmailMessages from '@/lib/i18n/messages/nl/email.json';
import dutchOptionMessages from '@/lib/i18n/messages/nl/options.json';

import type { Translate } from '@/lib/i18n/translate';
import type { ReactNode } from 'react';

// Card #703: the language an e-mail is written in. `translate` is scoped to
// the `email` namespace; `rich` fills tags such as <strong> with elements.
// `translateIn` reaches the label catalogs the screens use (`bookings`,
// `options`), so a mail names a payment method or a relationship the same way
// the dashboard does. Templates without a language stay Dutch, as they were
// before.

type RichValue = string | number | ((chunks: ReactNode) => ReactNode);

export interface EmailTranslate extends Translate {
  rich: (key: string, values: Record<string, RichValue>) => ReactNode;
}

export interface EmailLanguage {
  locale: EnabledLocale;
  translate: EmailTranslate;
  /** A translator for another namespace, for example `bookings` or `options`. */
  translateIn: (namespace: string) => Translate;
}

function translatorFor(locale: EnabledLocale, messages: MessageTree, namespace: string) {
  return createTranslator({
    locale: intlTagOf(locale),
    messages,
    namespace,
    timeZone: DEFAULT_TIME_ZONE,
  });
}

function emailLanguageOf(locale: EnabledLocale, messages: MessageTree): EmailLanguage {
  // Keys are plain strings (no global AppConfig); the catalog test checks them.
  return {
    locale,
    translate: translatorFor(locale, messages, 'email') as unknown as EmailTranslate,
    translateIn: (namespace) => translatorFor(locale, messages, namespace) as unknown as Translate,
  };
}

export const DUTCH_EMAIL_LANGUAGE: EmailLanguage = emailLanguageOf('nl', {
  email: dutchEmailMessages,
  bookings: dutchBookingMessages,
  options: dutchOptionMessages,
});

/** The language of one recipient, with English for keys the catalog lacks. */
export async function emailLanguageFor(locale: EnabledLocale): Promise<EmailLanguage> {
  return emailLanguageOf(locale, await loadMessages(locale));
}

/** Whether the e-mail reads right-to-left. */
export function isRightToLeft({ locale }: EmailLanguage): boolean {
  return directionOf(locale) === 'rtl';
}
