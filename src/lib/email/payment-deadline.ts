import { dutchText } from '@/lib/i18n/dutch-text';

import type { Translate } from '@/lib/i18n/translate';

export type PaymentDeadlineUnit = 'dagen' | 'uur' | 'weken';

const SINGULAR_LABEL: Record<PaymentDeadlineUnit, string> = {
  dagen: 'dag',
  uur: 'uur',
  weken: 'week',
};

export const MAX_DEADLINE_AMOUNT: Record<PaymentDeadlineUnit, number> = {
  dagen: 90,
  uur: 168,
  weken: 12,
};

/** Dutch term text such as "1 dag", "5 dagen", "1 uur", "1 week", "3 weken". No unit conversion. */
export function formatPaymentDeadline(amount: number, unit: PaymentDeadlineUnit): string {
  return amount === 1 ? `1 ${SINGULAR_LABEL[unit]}` : `${amount} ${unit}`;
}

/**
 * Returns an error message for an invalid custom amount, or null when it is valid. Dutch unless a
 * translator (namespace bookings.detail.reminder) is given.
 */
export function validateCustomDeadlineAmount(
  rawAmount: string,
  unit: PaymentDeadlineUnit,
  translate: Translate = dutchText('bookings.detail.reminder'),
): string | null {
  const trimmed = rawAmount.trim();
  if (!/^\d+$/.test(trimmed) || Number(trimmed) < 1) {
    return translate('amountInteger');
  }
  const maximum = MAX_DEADLINE_AMOUNT[unit];
  if (Number(trimmed) > maximum) {
    return translate('amountMaximum', { maximum, unit: translate(`unitNames.${unit}`) });
  }
  return null;
}

// Card #703: the term reaches the e-mail as Dutch text ("48 uur", "1 week");
// read it back to name it in the recipient's language.
const DEADLINE_PATTERN = /^(\d+) (uur|dag|dagen|week|weken)$/;
const DEADLINE_MESSAGE_KEY: Record<string, 'hours' | 'days' | 'weeks'> = {
  uur: 'hours',
  dag: 'days',
  dagen: 'days',
  week: 'weeks',
  weken: 'weeks',
};

/** The term in the language of `translate` (scoped to `email`); unknown text stays as it is. */
export function localizePaymentDeadline(deadline: string, translate: Translate): string {
  const match = DEADLINE_PATTERN.exec(deadline.trim());
  if (!match) {
    return deadline;
  }
  return translate(`deadline.${DEADLINE_MESSAGE_KEY[match[2]]}`, { count: Number(match[1]) });
}
