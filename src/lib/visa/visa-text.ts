import { dutchText } from '@/lib/i18n/dutch-text';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';

/**
 * Card #703: the language of the visa board's plain-text helpers. `translate`
 * reads the `bookings.visa` namespace. Every helper defaults to Dutch, so the
 * daily check and the unit tests keep their Dutch output.
 */
export interface VisaText {
  translate: Translate;
  locale: EnabledLocale;
}

export const DUTCH_VISA_TEXT: VisaText = {
  translate: dutchText('bookings.visa'),
  locale: 'nl',
};

/** "1 dag" / "5 dagen". */
export function formatDayCount(count: number, text: VisaText): string {
  return text.translate('days', { count });
}
