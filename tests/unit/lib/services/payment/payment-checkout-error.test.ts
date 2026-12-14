import { describe, expect, it } from 'vitest';

import {
  PAYMENT_CHECKOUT_FALLBACK,
  paymentCheckoutErrorText,
  paymentCheckoutFailureText,
} from '@/lib/services/payment/payment-checkout-error';

describe('paymentCheckoutErrorText (card #646 §11)', () => {
  it('words PAYMENT_LINK_EXPIRED for the pilgrim (A3)', () => {
    expect(paymentCheckoutErrorText({ code: 'PAYMENT_LINK_EXPIRED', error: 'expired' })).toBe(
      'Deze betaallink is niet meer geldig. Neem contact op met de organisatie.',
    );
  });

  it('words AMENDMENT_IN_PROGRESS and AMOUNT_EXCEEDS_OPEN in plain Dutch', () => {
    expect(paymentCheckoutErrorText({ code: 'AMENDMENT_IN_PROGRESS', error: 'x' })).toContain(
      'wordt op dit moment gewijzigd',
    );
    expect(paymentCheckoutErrorText({ code: 'AMOUNT_EXCEEDS_OPEN', error: 'x' })).toContain(
      'hoger dan wat er nog openstaat',
    );
  });

  it('shows the Dutch `error` string of other { code, error } refusals', () => {
    expect(paymentCheckoutErrorText({ code: 'OTHER', error: 'Betalen kan nu niet.' })).toBe(
      'Betalen kan nu niet.',
    );
  });

  it('keeps reading the older { error: { message } } shape', () => {
    expect(paymentCheckoutErrorText({ error: { message: 'Oud formaat' } })).toBe('Oud formaat');
  });

  it('falls back when the body is empty or not JSON', () => {
    expect(paymentCheckoutErrorText(null)).toBe(PAYMENT_CHECKOUT_FALLBACK);
    expect(paymentCheckoutErrorText({})).toBe(PAYMENT_CHECKOUT_FALLBACK);
  });
});

describe('paymentCheckoutFailureText (chaos UC-CHAOS-012 / 019)', () => {
  it('never shows the backend text for a server error', () => {
    expect(
      paymentCheckoutFailureText(500, { error: 'Er is een fout opgetreden: Stripe said no' }),
    ).toBe(PAYMENT_CHECKOUT_FALLBACK);
    expect(paymentCheckoutFailureText(503, null)).toBe(PAYMENT_CHECKOUT_FALLBACK);
  });

  it('keeps the refusal text for a client error', () => {
    expect(
      paymentCheckoutFailureText(409, { code: 'AMENDMENT_IN_PROGRESS', error: 'x' }),
    ).toContain('wordt op dit moment gewijzigd');
  });

  it('mentions the payment and a retry in the fallback', () => {
    expect(PAYMENT_CHECKOUT_FALLBACK).toMatch(/betaling/);
    expect(PAYMENT_CHECKOUT_FALLBACK).toMatch(/opnieuw/);
  });
});
