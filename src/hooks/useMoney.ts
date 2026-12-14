'use client';

import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { formatCurrency } from '@/lib/i18n/format';
import { useAppLocale } from '@/hooks/useAppLocale';

/**
 * Card #703: `money(amount)` writes an amount in the active language. The
 * currency stays the euro, Dutch keeps "€ 1.234,00" and Arabic isolates the
 * amount left-to-right with Western digits.
 */
export function useMoney(): (amount: number) => string {
  const locale = useAppLocale();
  return (amount) => isolateLeftToRight(formatCurrency(amount, locale), locale);
}
