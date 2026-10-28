import { describe, expect, it } from 'vitest';

import { buildDateRange } from '@/lib/utils/date-utils';
import { formatPaymentMethod, resolveDisplayPaymentMethod } from '@/lib/utils/payment-method-label';

describe('formatPaymentMethod', () => {
  it('maps known providers to their Dutch label', () => {
    expect(formatPaymentMethod('ideal')).toBe('iDEAL');
    expect(formatPaymentMethod('credit_card')).toBe('Creditcard');
  });

  it('labels the generic Stripe online provider', () => {
    expect(formatPaymentMethod('online')).toBe('Online betalen');
  });

  it('maps the Mollie creditcard key to Creditcard', () => {
    expect(formatPaymentMethod('creditcard')).toBe('Creditcard');
  });

  it('falls back to a capitalized raw value and "Onbekend" for null', () => {
    expect(formatPaymentMethod('klarna')).toBe('Klarna');
    expect(formatPaymentMethod(null)).toBe('Onbekend');
  });
});

describe('resolveDisplayPaymentMethod', () => {
  it('prefers the provider over the payment method', () => {
    expect(
      resolveDisplayPaymentMethod({ payment_provider: 'bancontact', payment_method: 'full' }),
    ).toBe('Bancontact');
  });

  it('labels the cash success flow regardless of the stored provider', () => {
    expect(
      resolveDisplayPaymentMethod({ payment_provider: 'ideal', payment_method: 'full' }, 'cash'),
    ).toBe('Contant betalen op kantoor');
  });
});

describe('buildDateRange', () => {
  it('joins both dates with t/m', () => {
    expect(buildDateRange('2026-12-20', '2026-12-29')).toBe(
      '20 december 2026 t/m 29 december 2026',
    );
  });

  it('falls back when no dates are known', () => {
    expect(buildDateRange(null, null)).toBe('Datum niet beschikbaar');
  });
});
