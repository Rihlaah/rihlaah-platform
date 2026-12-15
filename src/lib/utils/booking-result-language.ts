// Card #703: the language of the booking result pages (success, cancel). A
// default page passes the visitor's locale and the translator of the `public`
// catalog; a custom template (always Dutch) and plain callers get the Dutch
// default, which reads the same nl catalog.

import { dutchText } from '@/lib/i18n/dutch-text';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';

export interface ResultLanguage {
  locale: EnabledLocale;
  /** Reads the `public` namespace ("result.success.paidTitle"). */
  translate: Translate;
}

export const DUTCH_RESULT_LANGUAGE: ResultLanguage = {
  locale: 'nl',
  translate: dutchText('public'),
};

/** The `public.paymentMethods` labels of a result language. */
export function paymentLabelsOf({ translate }: ResultLanguage): Translate {
  return (key, values) => translate(`paymentMethods.${key}`, values);
}
