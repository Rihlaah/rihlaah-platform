import { describe, expect, it } from 'vitest';

import {
  isBancontactEnabled,
  isCashEnabled,
  isCreditCardEnabled,
  isIdealEnabled,
} from '@/lib/utils/payment-provider-enablement';

// Card #270: these predicates decide both which radio rows the checkout and
// booking-failed pages render AND which providers the server-side
// payment-method endpoint accepts, so they must live in a plain module that
// is callable from a route handler (not inside a 'use client' component).
describe('payment provider enablement', () => {
  it('treats an empty config as nothing enabled', () => {
    expect(isIdealEnabled({})).toBe(false);
    expect(isBancontactEnabled({})).toBe(false);
    expect(isCreditCardEnabled({})).toBe(false);
    expect(isCashEnabled({})).toBe(false);
  });

  it('accepts every persisted synonym for iDEAL', () => {
    expect(isIdealEnabled({ ideal: true })).toBe(true);
    expect(isIdealEnabled({ IDEAL: true })).toBe(true);
    expect(isIdealEnabled({ ideal_payment: true })).toBe(true);
  });

  it('accepts every persisted synonym for Bancontact', () => {
    expect(isBancontactEnabled({ bancontact: true })).toBe(true);
    expect(isBancontactEnabled({ Bancontact: true })).toBe(true);
    expect(isBancontactEnabled({ bancontact_payment: true })).toBe(true);
  });

  it('accepts every persisted synonym for credit card', () => {
    expect(isCreditCardEnabled({ credit_card: true })).toBe(true);
    expect(isCreditCardEnabled({ credit_debit: true })).toBe(true);
    expect(isCreditCardEnabled({ 'credit-/debetkaarten_(eer)': true })).toBe(true);
    expect(isCreditCardEnabled({ creditcard: true })).toBe(true);
    expect(isCreditCardEnabled({ credit__debetkaarten__eer_: true })).toBe(true);
  });

  it('accepts every persisted synonym for cash', () => {
    expect(isCashEnabled({ cash: true })).toBe(true);
    expect(isCashEnabled({ contant_betaling: true })).toBe(true);
    expect(isCashEnabled({ contante_betaling: true })).toBe(true);
  });

  it('ignores explicitly disabled synonyms', () => {
    expect(isCashEnabled({ cash: false, contante_betaling: false })).toBe(false);
    expect(isIdealEnabled({ ideal: false, unrelated: true })).toBe(false);
  });
});
