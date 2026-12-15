import { describe, expect, it } from 'vitest';

import { mollieLocaleOf } from '@/lib/services/payments/provider-locale';

// Card #703: the hosted checkout of Mollie is Dutch for a Dutch visitor (as it
// was before the card) and English for the others: Mollie has no Arabic.

describe('mollieLocaleOf', () => {
  it('keeps the Dutch checkout for a Dutch visitor', () => {
    expect(mollieLocaleOf('nl')).toBe('nl_NL');
  });

  it('gives English to an English visitor', () => {
    expect(mollieLocaleOf('en')).toBe('en_GB');
  });

  it('gives English to an Arabic visitor, which Mollie cannot show', () => {
    expect(mollieLocaleOf('ar')).toBe('en_GB');
  });
});
