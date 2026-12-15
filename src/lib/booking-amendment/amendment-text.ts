import { dutchText } from '@/lib/i18n/dutch-text';
import { formatCurrency } from '@/lib/i18n/format';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';

/**
 * Card #703: the language of the "Boeking wijzigen" wizard's plain-text
 * helpers. `translate` reads the `bookings.amend` namespace. Every helper
 * defaults to Dutch, so server code and unit tests keep their Dutch output.
 */
export interface AmendmentText {
  translate: Translate;
  locale: EnabledLocale;
}

export const DUTCH_AMENDMENT_TEXT: AmendmentText = {
  translate: dutchText('bookings.amend'),
  locale: 'nl',
};

const FIRST_STRONG_ISOLATE = '⁨';
const POP_DIRECTIONAL_ISOLATE = '⁩';

/**
 * An euro amount inside a sentence. Other languages than Dutch get invisible
 * direction isolates, so the amount keeps its order in right-to-left text.
 */
export function euroInText(amount: number, text: AmendmentText): string {
  const formatted = formatCurrency(amount, text.locale);
  return text.locale === 'nl'
    ? formatted
    : `${FIRST_STRONG_ISOLATE}${formatted}${POP_DIRECTIONAL_ISOLATE}`;
}
