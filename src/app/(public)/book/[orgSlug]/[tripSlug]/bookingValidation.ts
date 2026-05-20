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
  { key: 'first_name', label: 'FirstName', useTrim: true },
  { key: 'last_name', label: 'LastName', useTrim: true },
  { key: 'address', label: 'Address', useTrim: true },
  { key: 'postal_code', label: 'PostalCode', useTrim: true },
  { key: 'city', label: 'City', useTrim: true },
  { key: 'land', label: 'Land', useTrim: true },
  { key: 'date_of_birth', label: 'DateOfBirth' },
  { key: 'phone', label: 'Phone', useTrim: true },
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
  const landUpper = land.trim().toUpperCase();
  const postalCodeTrimmed = postal_code.trim().toUpperCase();

  if (landUpper === 'NEDERLAND' || landUpper === 'NL') {
    const dutchPostalCodeRegex = /^\d{4}\s?[A-Z]{2}$/;
    if (!dutchPostalCodeRegex.test(postalCodeTrimmed)) {
      return 'PostalCode moet het formaat 1234 AB hebben (Nederland)';
    }
    return null;
  }

  if (landUpper === 'BELGIË' || landUpper === 'BELGIE' || landUpper === 'BE') {
    const belgianPostalCodeRegex = /^\d{4}$/;
    if (!belgianPostalCodeRegex.test(postalCodeTrimmed)) {
      return 'PostalCode moet het formaat 1234 hebben (België)';
    }
    return null;
  }

  return null;
}

export function normalizePostalCode(postal_code: string): string {
  const postalCodeTrimmed = postal_code.trim().toUpperCase();
  const dutchPostalCodeRegex = /^\d{4}\s?[A-Z]{2}$/;

  if (dutchPostalCodeRegex.test(postalCodeTrimmed)) {
    return postalCodeTrimmed.replace(/(\d{4})([A-Z]{2})/, '$1 $2');
  }

  return postal_code;
}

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

  const emailError = validateEmailFormat(fields.emailadres);
  if (emailError) {
    errors.emailadres = emailError;
  }

  if (!fields.termsAccepted) {
    errors.terms = 'U moet akkoord gaan met de algemene voorwaarden';
  }

  return errors;
}
