import { describe, expect, it } from 'vitest';

import {
  BookingCreateRefusal,
  CONFIRM_AND_PAY_LABEL,
  expectedTotalCentsFor,
  formatEuroCents,
  priceConfirmationFor,
  readBookingCreateRefusal,
  toTotalCents,
} from '@/lib/utils/booking-price-confirmation';

const DISCOUNTED_PAGE_CENTS = 135000;
const UNDISCOUNTED_PAGE_CENTS = 150000;
const CHANGED_TOTAL_CENTS = 140000;
const OTHER_PAGE_CENTS = 120000;
const HTTP_TOO_MANY_REQUESTS = 429;
const PAGE_TOTALS = {
  withDiscountCents: DISCOUNTED_PAGE_CENTS,
  withoutDiscountCents: UNDISCOUNTED_PAGE_CENTS,
};

function refusal(code: string | null, newTotalCents: number | null, discountCode = 'ZOMER10') {
  return new BookingCreateRefusal({ message: 'server copy', code, newTotalCents, discountCode });
}

function jsonResponse(body: unknown, status = 409) {
  return new Response(JSON.stringify(body), { status });
}

describe('readBookingCreateRefusal (card #297)', () => {
  it('reads the code, the Dutch error and the server total', async () => {
    const parsed = await readBookingCreateRefusal(
      jsonResponse({
        code: 'DISCOUNT_EXPIRED',
        error: 'Deze kortingscode is verlopen.',
        new_total_cents: 150000,
        discount_code: 'ZOMER10',
      }),
    );

    expect(parsed).toMatchObject({
      message: 'Deze kortingscode is verlopen.',
      code: 'DISCOUNT_EXPIRED',
      newTotalCents: 150000,
      discountCode: 'ZOMER10',
    });
  });

  it('keeps the Dutch RATE_LIMITED text with its seconds', async () => {
    const text = 'Te veel verzoeken. Probeer het over 42 seconden opnieuw.';
    const parsed = await readBookingCreateRefusal(
      jsonResponse({ code: 'RATE_LIMITED', error: text }, HTTP_TOO_MANY_REQUESTS),
    );

    expect(parsed.message).toBe(text);
    expect(priceConfirmationFor(parsed, PAGE_TOTALS)).toBeNull();
  });

  it('falls back to Dutch copy for a body that is not JSON', async () => {
    const parsed = await readBookingCreateRefusal(new Response('<html>', { status: 502 }));

    expect(parsed).toMatchObject({ message: 'Fout bij aanmaken van boeking', code: null });
  });
});

describe('priceConfirmationFor (card #297, DECISIONS §B)', () => {
  it('drops the code and names the new total after a DISCOUNT_* refusal', () => {
    expect(
      priceConfirmationFor(refusal('DISCOUNT_EXHAUSTED', UNDISCOUNTED_PAGE_CENTS), PAGE_TOTALS),
    ).toEqual({
      message: 'Kortingscode ZOMER10 is niet meer geldig. Het nieuwe totaal is € 1.500,00.',
      confirmedTotalCents: UNDISCOUNTED_PAGE_CENTS,
      displayedTotalCents: UNDISCOUNTED_PAGE_CENTS,
      removesDiscount: true,
    });
  });

  it('keeps the code and asks to confirm again after PRICE_CHANGED', () => {
    expect(
      priceConfirmationFor(refusal('PRICE_CHANGED', CHANGED_TOTAL_CENTS), PAGE_TOTALS),
    ).toEqual({
      message:
        'De prijs van deze reis is gewijzigd. Het nieuwe totaal is € 1.400,00. ' +
        'Controleer uw boeking en bevestig opnieuw.',
      confirmedTotalCents: CHANGED_TOTAL_CENTS,
      displayedTotalCents: DISCOUNTED_PAGE_CENTS,
      removesDiscount: false,
    });
  });

  it('ignores other errors and refusals without a server total', () => {
    expect(priceConfirmationFor(new Error('x'), PAGE_TOTALS)).toBeNull();
    expect(
      priceConfirmationFor(refusal('TRIP_SOLD_OUT', UNDISCOUNTED_PAGE_CENTS), PAGE_TOTALS),
    ).toBeNull();
    expect(priceConfirmationFor(refusal('PRICE_CHANGED', null), PAGE_TOTALS)).toBeNull();
  });
});

describe('expectedTotalCentsFor', () => {
  const confirmation = priceConfirmationFor(
    refusal('PRICE_CHANGED', CHANGED_TOTAL_CENTS),
    PAGE_TOTALS,
  );

  it('sends the confirmed total while the page total is unchanged', () => {
    expect(expectedTotalCentsFor(confirmation, DISCOUNTED_PAGE_CENTS)).toBe(CHANGED_TOTAL_CENTS);
  });

  it('sends the page total once the selection changed, or without a confirmation', () => {
    expect(expectedTotalCentsFor(confirmation, OTHER_PAGE_CENTS)).toBe(OTHER_PAGE_CENTS);
    expect(expectedTotalCentsFor(null, DISCOUNTED_PAGE_CENTS)).toBe(DISCOUNTED_PAGE_CENTS);
  });
});

describe('formatting helpers', () => {
  /* eslint-disable no-magic-numbers -- a table of literal euro amounts */
  it.each([
    [1500, 150, DISCOUNTED_PAGE_CENTS],
    [100, 250, 0],
    [0.1 + 0.2, 0, 30],
    /* eslint-enable no-magic-numbers */
  ])('turns %s minus %s into %s cents, never below zero', (total, discount, cents) => {
    expect(toTotalCents(total, discount)).toBe(cents);
  });

  it('formats cents the Dutch way', () => {
    expect(formatEuroCents(UNDISCOUNTED_PAGE_CENTS)).toBe('1.500,00');
    expect(CONFIRM_AND_PAY_LABEL).toBe('Bevestigen en betalen');
  });
});
