import { dutchText } from '@/lib/i18n/dutch-text';

import type { AmendmentText } from '@/lib/booking-amendment/amendment-text';

/**
 * Card #703: the language of the refund helpers. `translate` reads the
 * `bookings.refund` namespace; helpers default to Dutch.
 */
export type RefundText = AmendmentText;

export const DUTCH_REFUND_TEXT: RefundText = {
  translate: dutchText('bookings.refund'),
  locale: 'nl',
};

const dutch = DUTCH_REFUND_TEXT.translate;

const KNOWN_KEYS = new Map(
  ['generic', 'unreachable', 'noOrganization', 'onlineExceeds'].map((key) => [
    dutch(`messages.${key}`),
    key,
  ]),
);

/** A sentence the refund code or the edge function words in Dutch, in the language of `text`. */
export function localizeRefundMessage(message: string, text: RefundText): string {
  const key = KNOWN_KEYS.get(message);
  return key ? text.translate(`messages.${key}`) : message;
}
