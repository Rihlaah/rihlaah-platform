import { ISO_COUNTRY_CODES } from '@/lib/constants/iso-country-codes';

// Card #683: ISO-2 countries with their Dutch names, the most common ones for our travellers first.

export interface CountryOption {
  value: string;
  label: string;
}

const PREFERRED_CODES = ['NL', 'BE', 'DE', 'MA', 'TR', 'SR', 'GB', 'FR'];

let cachedOptions: CountryOption[] | null = null;

function dutchNameOf(names: Intl.DisplayNames, code: string): string {
  try {
    return names.of(code) ?? code;
  } catch {
    return code;
  }
}

export function dutchCountryOptions(): CountryOption[] {
  if (cachedOptions) {
    return cachedOptions;
  }
  const names = new Intl.DisplayNames(['nl'], { type: 'region' });
  const all: CountryOption[] = ISO_COUNTRY_CODES.map((code) => ({
    value: code,
    label: dutchNameOf(names, code),
  }));
  const preferred = PREFERRED_CODES.map((code) =>
    all.find((option) => option.value === code),
  ).filter((option): option is CountryOption => !!option);
  const rest = all
    .filter((option) => !PREFERRED_CODES.includes(option.value))
    .sort((first, second) => first.label.localeCompare(second.label, 'nl'));
  const options = [...preferred, ...rest];
  cachedOptions = options;
  return options;
}

export function dutchCountryName(code: string): string {
  return dutchCountryOptions().find((option) => option.value === code)?.label ?? code;
}
