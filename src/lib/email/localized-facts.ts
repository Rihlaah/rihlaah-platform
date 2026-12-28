import { formatCalendarDate, formatCurrency, formatList } from '@/lib/i18n/format';

import type { EmailLanguage } from './email-language';

// Card #703: callers hand over the amount or date as the Dutch text they have
// always written, and the raw value next to it. Dutch keeps the caller's text
// word for word; another language formats the raw value itself. Without a raw
// value the text stays as it is.

const ISO_DATE_LENGTH = 10;

export function localizedAmount(
  language: EmailLanguage,
  dutchText: string,
  amount: number | undefined,
): string {
  if (language.locale === 'nl' || amount === undefined) {
    return dutchText;
  }
  return formatCurrency(amount, language.locale);
}

// `isoDate` null = the date is not known (the caller's text says "Niet
// opgegeven"); undefined = the caller gave no raw value, keep its text.
export function localizedDate(
  language: EmailLanguage,
  dutchText: string,
  isoDate: string | null | undefined,
): string {
  if (language.locale === 'nl' || isoDate === undefined) {
    return dutchText;
  }
  if (!isoDate) {
    return language.translate('common.notProvided');
  }
  return formatCalendarDate(isoDate.slice(0, ISO_DATE_LENGTH), language.locale);
}

/** Names in a row: Dutch keeps the comma-joined text it always had. */
export function joinedNames(language: EmailLanguage, names: string[]): string {
  return language.locale === 'nl' ? names.join(', ') : formatList(names, language.locale);
}

// Callers hand over `null` when they do not know a name; the language of the
// mail writes the stand-in ("Geachte klant", "Dear customer", ...).

/** The customer, in a payment mail ("Geachte klant"). */
export function customerNameFor(language: EmailLanguage, name: string | null | undefined): string {
  return name || language.translate('common.fallbackCustomerName');
}

/** The main booker, in a booking mail ("Beste klant"). */
export function bookerNameFor(language: EmailLanguage, name: string | null | undefined): string {
  return name || language.translate('common.fallbackBookerName');
}

/** The trip, when the caller has no trip name ("Reis"). */
export function tripNameFor(language: EmailLanguage, name: string | null | undefined): string {
  return name || language.translate('common.fallbackTripName');
}

/** The pilgrim, in a pilgrim mail without a first name ("Pelgrim"). */
export function pilgrimNameFor(language: EmailLanguage, name: string | null | undefined): string {
  return name || language.translate('common.fallbackPilgrimName');
}
