import { resolveCountryCode, validatePhoneNumber } from '@/lib/utils/phone';
import { normalizePostalCode, validatePostalCodeForCountry } from '@/lib/utils/postal-code';

export interface ValidationFields {
  aanhef: string;
  first_name: string;
  last_name: string;
  address: string;
  postal_code: string;
  city: string;
  land: string;
  date_of_birth: string;
  phone: string;
  emailadres: string;
  termsAccepted: boolean;
}

const REQUIRED_FIELD_RULES: Array<{
  key: keyof ValidationFields;
  label: string;
  useTrim?: boolean;
}> = [
  { key: 'aanhef', label: 'Aanhef' },
  { key: 'first_name', label: 'Voornaam', useTrim: true },
  { key: 'last_name', label: 'Achternaam', useTrim: true },
  { key: 'address', label: 'Adres', useTrim: true },
  { key: 'postal_code', label: 'Postcode', useTrim: true },
  { key: 'city', label: 'Stad', useTrim: true },
  { key: 'land', label: 'Land', useTrim: true },
  { key: 'date_of_birth', label: 'Geboortedatum' },
  { key: 'phone', label: 'Telefoon', useTrim: true },
  { key: 'emailadres', label: 'E-mailadres', useTrim: true },
];

function isFieldEmpty(value: string | boolean, useTrim?: boolean): boolean {
  if (typeof value === 'boolean') {
    return !value;
  }
  return useTrim ? !value.trim() : !value;
}

function validateRequiredFields(fields: ValidationFields): Record<string, string> {
  const errors: Record<string, string> = {};

  for (const rule of REQUIRED_FIELD_RULES) {
    if (isFieldEmpty(fields[rule.key], rule.useTrim)) {
      errors[rule.key] = `${rule.label} is verplicht`;
    }
  }

  return errors;
}

export function validatePostalCode(postal_code: string, land: string): string | null {
  return validatePostalCodeForCountry(postal_code, land);
}

export { normalizePostalCode };

function validateEmailFormat(emailadres: string): string | null {
  if (!emailadres.trim()) {
    return null;
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(emailadres.trim())) {
    return 'Ongeldig e-mailadres formaat';
  }
  return null;
}

export function validateBookingForm(fields: ValidationFields): Record<string, string> {
  const errors = validateRequiredFields(fields);

  if (fields.postal_code.trim() && fields.land.trim()) {
    const postalCodeError = validatePostalCode(fields.postal_code, fields.land);
    if (postalCodeError) {
      errors.postal_code = postalCodeError;
    }
  }

  if (fields.phone.trim()) {
    const phoneError = validatePhoneNumber(fields.phone, resolveCountryCode(fields.land));
    if (phoneError) {
      errors.phone = phoneError;
    }
  }

  const emailError = validateEmailFormat(fields.emailadres);
  if (emailError) {
    errors.emailadres = emailError;
  }

  if (!fields.termsAccepted) {
    errors.terms = 'U moet akkoord gaan met de algemene voorwaarden';
  }

  return errors;
}
