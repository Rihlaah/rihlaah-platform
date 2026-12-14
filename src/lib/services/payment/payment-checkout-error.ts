/**
 * Card #646 §11 (P7): the text the public pay page shows when payment-checkout
 * refuses. The backend answers `{ code, error }` (B12); older answers carry
 * `{ error: { message } }`. Known codes get plain Dutch text for the pilgrim.
 */

export const PAYMENT_CHECKOUT_FALLBACK =
  'De betaling kon niet worden gestart. Probeer het opnieuw.';

const HTTP_SERVER_ERROR = 500;

export const PAYMENT_LINK_EXPIRED_TEXT =
  'Deze betaallink is niet meer geldig. Neem contact op met de organisatie.';

const CODE_TEXTS: Record<string, string> = {
  PAYMENT_LINK_EXPIRED: PAYMENT_LINK_EXPIRED_TEXT,
  AMENDMENT_IN_PROGRESS:
    'Deze boeking wordt op dit moment gewijzigd. Probeer het over een paar minuten opnieuw.',
  AMOUNT_EXCEEDS_OPEN:
    'Dit bedrag is hoger dan wat er nog openstaat. Neem contact op met de organisatie.',
};

function legacyMessage(error: unknown): string | null {
  if (typeof error === 'string' && error) {
    return error;
  }
  const message = (error as { message?: unknown } | null)?.message;
  return typeof message === 'string' && message ? message : null;
}

export function paymentCheckoutErrorText(body: unknown): string {
  const record = (body && typeof body === 'object' ? body : {}) as {
    code?: unknown;
    error?: unknown;
  };
  const known = typeof record.code === 'string' ? CODE_TEXTS[record.code] : undefined;
  return known ?? legacyMessage(record.error) ?? PAYMENT_CHECKOUT_FALLBACK;
}

/**
 * The text for a refused payment-checkout call. A server error (the function or
 * the payment provider is down) never shows the backend text: it can be raw or
 * name the provider, so the pilgrim gets the plain fallback and tries again.
 */
export function paymentCheckoutFailureText(status: number, body: unknown): string {
  return status >= HTTP_SERVER_ERROR ? PAYMENT_CHECKOUT_FALLBACK : paymentCheckoutErrorText(body);
}
