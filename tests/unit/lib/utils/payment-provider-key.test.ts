import { describe, expect, it } from 'vitest';

import { normalizePaymentProviderKey } from '@/lib/utils/payment-provider-key';

// Card #270: the booking-failed retry page seeds its payment-method radio
// list from the booking's persisted `payment_provider` value, which was
// written by whichever synonym the booking flow used at creation time
// (PaymentSection.tsx's PaymentProviders config keys). This normalizes that
// raw value to the canonical radio value the CelebrityHolidaysHadj payment list uses:
// 'ideal' | 'bancontact' | 'creditcard' | 'cash'.
describe('normalizePaymentProviderKey', () => {
  it('passes through already-canonical values unchanged', () => {
    expect(normalizePaymentProviderKey('ideal')).toBe('ideal');
    expect(normalizePaymentProviderKey('bancontact')).toBe('bancontact');
    expect(normalizePaymentProviderKey('creditcard')).toBe('creditcard');
    expect(normalizePaymentProviderKey('cash')).toBe('cash');
  });

  it('keeps the generic online key', () => {
    expect(normalizePaymentProviderKey('online')).toBe('online');
  });

  it('maps credit card synonyms to "creditcard"', () => {
    expect(normalizePaymentProviderKey('credit_card')).toBe('creditcard');
    expect(normalizePaymentProviderKey('credit_debit')).toBe('creditcard');
    expect(normalizePaymentProviderKey('card')).toBe('creditcard');
  });

  it('maps cash synonyms to "cash"', () => {
    expect(normalizePaymentProviderKey('contant_betaling')).toBe('cash');
    expect(normalizePaymentProviderKey('contante_betaling')).toBe('cash');
  });

  it('is case-insensitive and trims whitespace', () => {
    expect(normalizePaymentProviderKey('  IDEAL  ')).toBe('ideal');
    expect(normalizePaymentProviderKey('Credit_Card')).toBe('creditcard');
  });

  it('returns an empty string for null, undefined, or unrecognized values', () => {
    expect(normalizePaymentProviderKey(null)).toBe('');
    expect(normalizePaymentProviderKey(undefined)).toBe('');
    expect(normalizePaymentProviderKey('sofort')).toBe('');
  });
});
