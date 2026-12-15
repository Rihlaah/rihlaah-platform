import { formatCurrency } from '@/lib/i18n/format';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';

/** Euro amounts as typed in the wizard: empty = 0, comma or dot decimals, never negative. */

const CENTS = 100;

export function toCents(amount: number): number {
  return Math.round(amount * CENTS);
}

export function fromCents(cents: number): number {
  return cents / CENTS;
}

/** The typed amount in euros, rounded to cents; null when it is not a valid amount. */
export function parseEuroInput(text: string): number | null {
  const trimmed = text.trim().replace(',', '.');
  if (trimmed === '') {
    return 0;
  }
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < 0) {
    return null;
  }
  return fromCents(toCents(value));
}

/** An amount as an input value: "2000" or "1650.50". */
export function formatEuroInput(amount: number): string {
  const rounded = fromCents(toCents(amount));
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

export function formatEuro(amount: number, locale: EnabledLocale = 'nl'): string {
  return formatCurrency(amount, locale);
}
