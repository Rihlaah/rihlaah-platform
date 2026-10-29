import { describe, expect, it } from 'vitest';

import { toMollieMethod } from '@/lib/services/payments/mollie/method-map';

describe('toMollieMethod', () => {
  it.each([
    ['ideal', 'ideal'],
    ['IDEAL', 'ideal'],
    ['bancontact', 'bancontact'],
    ['creditcard', 'creditcard'],
    ['credit_card', 'creditcard'],
    ['card', 'creditcard'],
    ['credit_debit', 'creditcard'],
  ])('maps %s to %s', (provider, method) => {
    expect(toMollieMethod(provider)).toBe(method);
  });

  it.each(['cash', 'contant_betaling', '', null, undefined, 'paypal'])(
    'returns null for %s',
    (provider) => {
      expect(toMollieMethod(provider)).toBeNull();
    },
  );
});
