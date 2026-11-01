// Phone numbers: parse what people type (NL/BE national, international), store
// E.164 (+31612345678) and display it with the country code exactly once.

import {
  COUNTRY_CODES,
  DEFAULT_COUNTRY_CODE,
  findCountryByCode,
} from '@/lib/constants/country-codes';

export const INVALID_PHONE_MESSAGE =
  'Vul een geldig telefoonnummer in (bijvoorbeeld +31 6 12345678).';

const ALLOWED_CHARACTERS = /^\+?[\d\s().-]+$/;
const INTERNATIONAL_PREFIX = '00';
const TRUNK_PREFIX = '0';
const MAX_E164_DIGITS = 15;
const MIN_E164_DIGITS = 8;
const GENERIC_NATIONAL_LENGTH = { min: 6, max: 12 };
const NATIONAL_LENGTHS: Record<string, { min: number; max: number }> = {
  NL: { min: 9, max: 9 },
  BE: { min: 8, max: 9 },
};

export type ParsedPhone = { isValid: true; e164: string } | { isValid: false };

const INVALID: ParsedPhone = { isValid: false };

function dialDigits(countryCode: string): string {
  return (findCountryByCode(countryCode)?.dialCode ?? '').replace('+', '');
}

function isValidNationalNumber(countryCode: string, national: string): boolean {
  const range = NATIONAL_LENGTHS[countryCode] ?? GENERIC_NATIONAL_LENGTH;
  return national.length >= range.min && national.length <= range.max;
}

function isValidE164Length(digits: string): boolean {
  return digits.length >= MIN_E164_DIGITS && digits.length <= MAX_E164_DIGITS;
}

// Longest dial code first, so +352 (LU) wins over a shorter prefix.
function findCountryForInternationalDigits(digits: string) {
  return [...COUNTRY_CODES]
    .sort((first, second) => second.dialCode.length - first.dialCode.length)
    .find((country) => digits.startsWith(country.dialCode.replace('+', '')));
}

function parseInternationalDigits(digits: string): ParsedPhone {
  const country = findCountryForInternationalDigits(digits);
  if (!country) {
    return isValidE164Length(digits) ? { isValid: true, e164: `+${digits}` } : INVALID;
  }
  const dial = country.dialCode.replace('+', '');
  const national = digits.slice(dial.length).replace(/^0/, '');
  if (!isValidNationalNumber(country.code, national)) {
    return INVALID;
  }
  return { isValid: true, e164: `+${dial}${national}` };
}

function parseNationalDigits(digits: string, defaultCountryCode: string): ParsedPhone {
  const national = digits.startsWith(TRUNK_PREFIX) ? digits.slice(1) : digits;
  if (!isValidNationalNumber(defaultCountryCode, national)) {
    return INVALID;
  }
  return { isValid: true, e164: `+${dialDigits(defaultCountryCode)}${national}` };
}

// "31612345678" without a plus: the dial code was typed as part of the number.
function looksLikeInternationalWithoutPlus(digits: string, defaultCountryCode: string): boolean {
  const dial = dialDigits(defaultCountryCode);
  const national = digits.slice(dial.length);
  return (
    !digits.startsWith(TRUNK_PREFIX) &&
    digits.startsWith(dial) &&
    isValidNationalNumber(defaultCountryCode, national)
  );
}

export function parsePhoneNumber(
  input: string | null | undefined,
  defaultCountryCode: string | null | undefined = DEFAULT_COUNTRY_CODE,
): ParsedPhone {
  const trimmed = (input ?? '').trim();
  const country = (defaultCountryCode || DEFAULT_COUNTRY_CODE).toUpperCase();
  if (!trimmed || !ALLOWED_CHARACTERS.test(trimmed) || !findCountryByCode(country)) {
    return INVALID;
  }
  const digits = trimmed.replace(/\D/g, '');
  if (trimmed.startsWith('+')) {
    return parseInternationalDigits(digits);
  }
  if (digits.startsWith(INTERNATIONAL_PREFIX)) {
    return parseInternationalDigits(digits.slice(INTERNATIONAL_PREFIX.length));
  }
  if (looksLikeInternationalWithoutPlus(digits, country)) {
    return parseInternationalDigits(digits);
  }
  return parseNationalDigits(digits, country);
}

/** Validation message for a required phone field, or null when valid. */
export function validatePhoneNumber(
  input: string,
  defaultCountryCode?: string | null,
): string | null {
  return parsePhoneNumber(input, defaultCountryCode).isValid ? null : INVALID_PHONE_MESSAGE;
}

/** E.164 for storage; the trimmed input when it cannot be parsed. */
export function toE164OrOriginal(input: string, defaultCountryCode?: string | null): string {
  const parsed = parsePhoneNumber(input, defaultCountryCode);
  return parsed.isValid ? parsed.e164 : input.trim();
}

function splitDialCode(e164: string): { dial: string; national: string } {
  const digits = e164.slice(1);
  const country = findCountryForInternationalDigits(digits);
  if (!country) {
    return { dial: '', national: digits };
  }
  const dialLength = country.dialCode.length - 1;
  return { dial: country.dialCode, national: digits.slice(dialLength) };
}

function groupNationalNumber(dial: string, national: string): string {
  const isDutchMobile = dial === '+31' && national.startsWith('6');
  return isDutchMobile ? `${national.slice(0, 1)} ${national.slice(1)}` : national;
}

/** "+31 6 12345678": the country code once, whatever form was stored. */
export function formatPhoneForDisplay(
  stored: string | null | undefined,
  countryCode?: string | null,
): string {
  if (!stored || !stored.trim()) {
    return '-';
  }
  const parsed = parsePhoneNumber(stored, countryCode);
  if (!parsed.isValid) {
    return stored.trim();
  }
  const { dial, national } = splitDialCode(parsed.e164);
  return dial ? `${dial} ${groupNationalNumber(dial, national)}` : parsed.e164;
}

function normalizeCountryName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/** ISO code for a country given by Dutch name or ISO code; the default (NL) when unknown. */
export function resolveCountryCode(country: string | null | undefined): string {
  const wanted = normalizeCountryName(country ?? '');
  const match = COUNTRY_CODES.find(
    (entry) => normalizeCountryName(entry.name) === wanted || entry.code.toLowerCase() === wanted,
  );
  return match?.code ?? DEFAULT_COUNTRY_CODE;
}
