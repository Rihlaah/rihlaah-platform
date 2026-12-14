import { useLocale } from 'next-intl';

import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { formatCurrency } from '@/lib/i18n/format';
import { toEnabledLocale } from '@/lib/i18n/locale-registry';

// Card #703: no 'use client' here on purpose. next-intl's useLocale works in a
// server component and in a client component, so both can use these hooks.

/**
 * `isolate(text)` keeps an amount, e-mail address, phone number or code
 * left-to-right inside Arabic text; other languages get the text back as it is.
 */
export function useLeftToRight(): (text: string) => string {
  const locale = toEnabledLocale(useLocale());
  return (text) => isolateLeftToRight(text, locale);
}

/**
 * `money(amount)` writes an amount in the active language. The currency stays
 * the euro, Dutch keeps "€ 1.234,00" and Arabic isolates the amount
 * left-to-right with Western digits.
 */
export function useMoney(): (amount: number) => string {
  const locale = toEnabledLocale(useLocale());
  return (amount) => isolateLeftToRight(formatCurrency(amount, locale), locale);
}
