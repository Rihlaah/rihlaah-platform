import { describe, expect, it } from 'vitest';

import { translatorFor } from '@/lib/i18n/server/translator';
import {
  createBookingErrorMapper,
  mapBookingErrorToResponse,
} from '@/lib/services/booking/booking-error-mapper';
import {
  type CheckoutConflictCode,
  CheckoutConflictError,
} from '@/lib/services/booking/stripe-session/checkout-conflict-error';

const HTTP_CONFLICT = 409;

const DUTCH_TEXTS: Record<CheckoutConflictCode, string> = {
  PAYMENT_ALREADY_COMPLETED: 'Deze betaling is al voldaan.',
  BOOKING_NOT_PENDING: 'Deze boeking kan niet meer betaald worden.',
  CHECKOUT_IN_PROGRESS: 'De betaling wordt al gestart. Probeer het over enkele seconden opnieuw.',
};
const CODES = Object.keys(DUTCH_TEXTS) as CheckoutConflictCode[];

async function answerIn(locale: 'nl' | 'en' | 'ar', code: CheckoutConflictCode) {
  const mapError = createBookingErrorMapper({ translate: await translatorFor(locale) });
  const response = mapError(new CheckoutConflictError(code), 'checkout');
  return { status: response.status, body: await response.json() };
}

describe('CheckoutConflictError answers', () => {
  it.each(CODES)('keeps the Dutch text of %s unchanged', async (code) => {
    const response = mapBookingErrorToResponse(new CheckoutConflictError(code), 'checkout');

    expect(response.status).toBe(HTTP_CONFLICT);
    expect(await response.json()).toEqual({ code: 'CONFLICT', error: DUTCH_TEXTS[code] });
  });

  it.each(CODES)('keeps the Dutch message on the error for the logs (%s)', (code) => {
    expect(new CheckoutConflictError(code).message).toBe(DUTCH_TEXTS[code]);
  });

  it.each(CODES)('answers %s in English', async (code) => {
    const { status, body } = await answerIn('en', code);

    expect(status).toBe(HTTP_CONFLICT);
    expect(body.error).not.toBe(DUTCH_TEXTS[code]);
    expect(body.error).toMatch(/^[A-Za-z]/);
  });

  it.each(CODES)('answers %s in Arabic', async (code) => {
    const { body } = await answerIn('ar', code);

    expect(body.error).toMatch(/[؀-ۿ]/);
  });
});
