import { formatNumber } from '@/lib/i18n/format';
import { intlTagOf } from '@/lib/i18n/locale-registry';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';

// Card #687: number and date text of the analytics page. Card #703: in the language of the
// viewer; the default is Dutch, so a caller without a language gets the old text.

const PERCENT_OPTIONS = { maximumFractionDigits: 1 };

export function formatCount(value: number, locale: EnabledLocale = 'nl'): string {
  return formatNumber(value, locale);
}

export function formatPercent(value: number, locale: EnabledLocale = 'nl'): string {
  return `${formatNumber(value, locale, PERCENT_OPTIONS)}%`;
}

/** `2026-12-11` as "11 dec."; the date is read as a local day, never shifted by a time zone. */
export function formatDay(day: string, locale: EnabledLocale = 'nl'): string {
  const [year, month, date] = day.split('-').map(Number);
  const format = new Intl.DateTimeFormat(intlTagOf(locale), { day: 'numeric', month: 'short' });
  return format.format(new Date(year, month - 1, date));
}
