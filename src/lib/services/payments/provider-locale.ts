import type { EnabledLocale } from '@/lib/i18n/locale-registry';

// Card #703: the language of the hosted checkout of a payment provider. A Dutch
// visitor keeps the Dutch checkout (as before the card); any other language gets
// English, because Mollie has no Arabic. Stripe Checkout picks the language of
// the browser itself (no locale is sent), so it needs nothing here.

export type MollieLocale = 'nl_NL' | 'en_GB';

export function mollieLocaleOf(locale: EnabledLocale): MollieLocale {
  return locale === 'nl' ? 'nl_NL' : 'en_GB';
}
