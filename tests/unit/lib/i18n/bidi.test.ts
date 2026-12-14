import { describe, expect, it } from 'vitest';

import { isolateAsLeftToRight, isolateLeftToRight } from '@/lib/i18n/bidi';
import { formatCurrency } from '@/lib/i18n/format';

// Card #703: amounts and codes keep their order inside right-to-left text.

const AMOUNT = 1234.5;

describe('isolateLeftToRight', () => {
  it('leaves Dutch and English text byte-identical', () => {
    const dutchAmount = formatCurrency(AMOUNT, 'nl');
    expect(isolateLeftToRight(dutchAmount, 'nl')).toBe(dutchAmount);
    expect(isolateLeftToRight('info@demo.nl', 'en')).toBe('info@demo.nl');
  });

  it('wraps Arabic text in a first-strong isolate', () => {
    expect(isolateLeftToRight('+31 20 123 45 67', 'ar')).toBe('\u2068+31 20 123 45 67\u2069');
  });

  it('keeps the right-to-left mark Intl puts in front of an Arabic amount', () => {
    const amount = formatCurrency(AMOUNT, 'ar');
    expect(amount.startsWith('\u200f')).toBe(true);
    expect(isolateLeftToRight(amount, 'ar')).toBe(`\u2068${amount}\u2069`);
  });
});

// Card #703: "2027/01/13" and "€ 0.00 -" came from digits and signs that followed the
// right-to-left paragraph. A numeric date or a signed amount is one run that reads left to right.
describe('isolateAsLeftToRight', () => {
  it('leaves Dutch and English text byte-identical', () => {
    expect(isolateAsLeftToRight('13-01-2027', 'nl')).toBe('13-01-2027');
    expect(isolateAsLeftToRight('- €\u00a05,00', 'en')).toBe('- €\u00a05,00');
  });

  it('wraps Arabic text in a left-to-right isolate, whatever its first letter is', () => {
    expect(isolateAsLeftToRight('13-01-2027', 'ar')).toBe('\u206613-01-2027\u2069');
  });

  it('drops the direction marks Intl adds, so the sign stays in front of the amount', () => {
    const amount = formatCurrency(AMOUNT, 'ar');
    expect(isolateAsLeftToRight(`- ${amount}`, 'ar')).toBe(
      `\u2066- ${amount.replaceAll('\u200f', '')}\u2069`,
    );
  });
});
