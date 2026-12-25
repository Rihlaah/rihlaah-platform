import { COUNTRY_ISO_CODES } from '@/lib/constants/country-iso-codes';
import { countryNameByCode } from '@/lib/i18n/country-names';
import { type EnabledLocale, intlTagOf } from '@/lib/i18n/locale-registry';

// Card #768: the countries of the nationality and address choices, by ISO code (what the
// registration stores), named in the page's language.

const FIRST_COUNTRY = 'NL';

export interface CountryOption {
  value: string;
  label: string;
}

export function countryOptions(locale: EnabledLocale, stored: string): CountryOption[] {
  const tag = intlTagOf(locale);
  const options = Object.entries(COUNTRY_ISO_CODES)
    .map(([name, code]) => ({ value: code, label: countryNameByCode(code, name, locale) }))
    .sort((first, second) => first.label.localeCompare(second.label, tag));
  const rank = (option: CountryOption) => (option.value === FIRST_COUNTRY ? 0 : 1);
  options.sort((first, second) => rank(first) - rank(second));
  const isUnlisted = stored !== '' && !options.some((option) => option.value === stored);
  return isUnlisted ? [{ value: stored, label: stored }, ...options] : options;
}
