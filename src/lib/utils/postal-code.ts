// Postcode rules for the Netherlands ("1234 AB") and Belgium (four digits).

const DUTCH_POSTAL_CODE = /^(\d{4})\s*([A-Za-z]{2})$/;
const BELGIAN_POSTAL_CODE = /^\d{4}$/;
const DUTCH_NAMES = ['NEDERLAND', 'NL'];
const BELGIAN_NAMES = ['BELGIË', 'BELGIE', 'BE'];

export const DUTCH_POSTAL_CODE_MESSAGE = 'Postcode moet het formaat 1234 AB hebben (Nederland)';
export const BELGIAN_POSTAL_CODE_MESSAGE = 'Postcode moet het formaat 1234 hebben (België)';

/** "1234ab" becomes "1234 AB"; anything else is only trimmed. */
export function normalizePostalCode(postalCode: string): string {
  const trimmed = postalCode.trim();
  const dutch = DUTCH_POSTAL_CODE.exec(trimmed);
  return dutch ? `${dutch[1]} ${dutch[2].toUpperCase()}` : trimmed;
}

/** Validation message for a postcode in the given country (name or ISO code), or null. */
export function validatePostalCodeForCountry(postalCode: string, country: string): string | null {
  const countryName = country.trim().toUpperCase();
  const normalized = normalizePostalCode(postalCode);
  if (DUTCH_NAMES.includes(countryName)) {
    return DUTCH_POSTAL_CODE.test(normalized) ? null : DUTCH_POSTAL_CODE_MESSAGE;
  }
  if (BELGIAN_NAMES.includes(countryName)) {
    return BELGIAN_POSTAL_CODE.test(normalized) ? null : BELGIAN_POSTAL_CODE_MESSAGE;
  }
  return null;
}
