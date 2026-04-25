export interface ValidationFields {
  aanhef: string;
  voornaam: string;
  achternaam: string;
  adres: string;
  postcode: string;
  plaats: string;
  land: string;
  geboortedatum: string;
  telefoon: string;
  emailadres: string;
  termsAccepted: boolean;
}

const REQUIRED_FIELD_RULES: Array<{
  key: keyof ValidationFields;
  label: string;
  useTrim?: boolean;
}> = [
  { key: 'aanhef', label: 'Aanhef' },
  { key: 'voornaam', label: 'Voornaam', useTrim: true },
  { key: 'achternaam', label: 'Achternaam', useTrim: true },
  { key: 'adres', label: 'Adres', useTrim: true },
  { key: 'postcode', label: 'Postcode', useTrim: true },
  { key: 'plaats', label: 'Plaats', useTrim: true },
  { key: 'land', label: 'Land', useTrim: true },
  { key: 'geboortedatum', label: 'Geboortedatum' },
  { key: 'telefoon', label: 'Telefoon', useTrim: true },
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

export function validatePostcode(postcode: string, land: string): string | null {
  const landUpper = land.trim().toUpperCase();
  const postcodeTrimmed = postcode.trim().toUpperCase();

  if (landUpper === 'NEDERLAND' || landUpper === 'NL') {
    const dutchPostcodeRegex = /^\d{4}\s?[A-Z]{2}$/;
    if (!dutchPostcodeRegex.test(postcodeTrimmed)) {
      return 'Postcode moet het formaat 1234 AB hebben (Nederland)';
    }
    return null;
  }

  if (landUpper === 'BELGIË' || landUpper === 'BELGIE' || landUpper === 'BE') {
    const belgianPostcodeRegex = /^\d{4}$/;
    if (!belgianPostcodeRegex.test(postcodeTrimmed)) {
      return 'Postcode moet het formaat 1234 hebben (België)';
    }
    return null;
  }

  return null;
}

export function normalizePostcode(postcode: string): string {
  const postcodeTrimmed = postcode.trim().toUpperCase();
  const dutchPostcodeRegex = /^\d{4}\s?[A-Z]{2}$/;

  if (dutchPostcodeRegex.test(postcodeTrimmed)) {
    return postcodeTrimmed.replace(/(\d{4})([A-Z]{2})/, '$1 $2');
  }

  return postcode;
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

  if (fields.postcode.trim() && fields.land.trim()) {
    const postcodeError = validatePostcode(fields.postcode, fields.land);
    if (postcodeError) {
      errors.postcode = postcodeError;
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
