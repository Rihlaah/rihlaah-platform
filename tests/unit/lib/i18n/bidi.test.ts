import { describe, expect, it } from 'vitest';

import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { formatCurrency } from '@/lib/i18n/format';

// Card #703: amounts and codes keep their order inside right-to-left text.

const AMOUNT = 1234.5;

describe('isolateLeftToRight', () => {
  it('leaves Dutch and English text byte-identical', () => {
    const dutchAmount = formatCurrency(AMOUNT, 'nl');
    expect(isolateLeftToRight(dutchAmount, 'nl')).toBe(dutchAmount);
    expect(isolateLeftToRight('info@demo.nl', 'en')).toBe('info@demo.nl');
  });

  it('wraps Arabic text in a left-to-right isolate', () => {
    expect(isolateLeftToRight('+31 20 123 45 67', 'ar')).toBe('\u2066+31 20 123 45 67\u2069');
  });

  it('drops the right-to-left mark Intl puts in front of an Arabic amount', () => {
    const amount = formatCurrency(AMOUNT, 'ar');
    expect(amount.startsWith('\u200f')).toBe(true);
    expect(isolateLeftToRight(amount, 'ar')).toBe('\u20661,234.50\u00a0€\u2069');
  });
});
