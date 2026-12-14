import { dutchText } from '@/lib/i18n/dutch-text';

import type { Translate } from '@/lib/i18n/translate';

/**
 * Card #646 §11 (P7): the text the public pay page shows when payment-checkout
 * refuses. The backend answers `{ code, error }` (B12); older answers carry
 * `{ error: { message } }`. Known codes get plain text for the pilgrim from
 * the `public.pay.errors` catalog (card #703); without a translator it is
 * Dutch (custom template pages stay Dutch).
 */

const dutchErrors = dutchText('public.pay.errors');

export const PAYMENT_CHECKOUT_FALLBACK = dutchErrors('fallback');

const HTTP_SERVER_ERROR = 500;

export const PAYMENT_LINK_EXPIRED_TEXT = dutchErrors('linkExpired');

const CODE_TEXT_KEYS: Record<string, string> = {
  PAYMENT_LINK_EXPIRED: 'linkExpired',
  AMENDMENT_IN_PROGRESS: 'amendmentInProgress',
  AMOUNT_EXCEEDS_OPEN: 'amountExceedsOpen',
};

function legacyMessage(error: unknown): string | null {
  if (typeof error === 'string' && error) {
    return error;
  }
  const message = (error as { message?: unknown } | null)?.message;
  return typeof message === 'string' && message ? message : null;
}

/** `translate` reads `public.pay.errors`. */
export function paymentCheckoutErrorText(
  body: unknown,
  translate: Translate = dutchErrors,
): string {
  const record = (body && typeof body === 'object' ? body : {}) as {
    code?: unknown;
    error?: unknown;
  };
  const knownKey = typeof record.code === 'string' ? CODE_TEXT_KEYS[record.code] : undefined;
  return (
    (knownKey ? translate(knownKey) : null) ?? legacyMessage(record.error) ?? translate('fallback')
  );
}

/**
 * The text for a refused payment-checkout call. A server error (the function or
 * the payment provider is down) never shows the backend text: it can be raw or
 * name the provider, so the pilgrim gets the plain fallback and tries again.
 */
export function paymentCheckoutFailureText(
  status: number,
  body: unknown,
  translate: Translate = dutchErrors,
): string {
  return status >= HTTP_SERVER_ERROR
    ? translate('fallback')
    : paymentCheckoutErrorText(body, translate);
}
