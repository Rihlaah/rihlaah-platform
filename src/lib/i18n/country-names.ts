import { COUNTRY_ISO_CODES } from '@/lib/constants/country-iso-codes';

import { type EnabledLocale, intlTagOf } from './locale-registry';

// Card #703: the stored country value is the Dutch name. The label shown is
// that name in Dutch, and the language's own country name in other languages
// (Intl.DisplayNames, ISO 3166-1 alpha-2). A name without a code keeps its
// stored name in every language.

const displayNamesByLocale = new Map<EnabledLocale, Intl.DisplayNames>();

function regionNamesFor(locale: EnabledLocale): Intl.DisplayNames {
  const cached = displayNamesByLocale.get(locale);
  if (cached) {
    return cached;
  }
  const created = new Intl.DisplayNames(intlTagOf(locale), { type: 'region' });
  displayNamesByLocale.set(locale, created);
  return created;
}

/** The country with this ISO code, named in the language; `storedName` is the Dutch fallback. */
export function countryNameByCode(
  isoCode: string | undefined,
  storedName: string,
  locale: EnabledLocale,
): string {
  if (locale === 'nl' || !isoCode) {
    return storedName;
  }
  return regionNamesFor(locale).of(isoCode.toUpperCase()) ?? storedName;
}

/** The label of a stored Dutch country name. */
export function countryLabel(storedName: string, locale: EnabledLocale): string {
  const isoCode = Object.hasOwn(COUNTRY_ISO_CODES, storedName)
    ? COUNTRY_ISO_CODES[storedName]
    : undefined;
  return countryNameByCode(isoCode, storedName, locale);
}
