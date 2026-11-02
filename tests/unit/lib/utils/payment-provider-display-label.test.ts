import { describe, expect, it } from 'vitest';

import { formatPaymentProvider } from '@/lib/utils/payment-provider-display-label';

describe('formatPaymentProvider', () => {
  it('shows the generic Stripe provider as Online betalen', () => {
    expect(formatPaymentProvider('online')).toBe('Online');
    expect(formatPaymentProvider(' Online ')).toBe('Online');
  });

  it('labels the known providers in Dutch', () => {
    expect(formatPaymentProvider('ideal')).toBe('iDEAL');
    expect(formatPaymentProvider('bancontact')).toBe('Bancontact');
    expect(formatPaymentProvider('credit_card')).toBe('Creditcard');
    expect(formatPaymentProvider('contant')).toBe('Contant');
  });

  it('falls back to Onbekend and a dash when empty', () => {
    expect(formatPaymentProvider('stripe')).toBe('Stripe');
    expect(formatPaymentProvider('mystery')).toBe('Onbekend');
    expect(formatPaymentProvider(null)).toBe('-');
  });
});
