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

function validateRequiredFields(fields: ValidationFields): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!fields.aanhef) {
    errors.aanhef = 'Aanhef is verplicht';
  }
  if (!fields.voornaam.trim()) {
    errors.voornaam = 'Voornaam is verplicht';
  }
  if (!fields.achternaam.trim()) {
    errors.achternaam = 'Achternaam is verplicht';
  }
  if (!fields.adres.trim()) {
    errors.adres = 'Adres is verplicht';
  }
  if (!fields.postcode.trim()) {
    errors.postcode = 'Postcode is verplicht';
  }
  if (!fields.plaats.trim()) {
    errors.plaats = 'Plaats is verplicht';
  }
  if (!fields.land.trim()) {
    errors.land = 'Land is verplicht';
  }
  if (!fields.geboortedatum) {
    errors.geboortedatum = 'Geboortedatum is verplicht';
  }
  if (!fields.telefoon.trim()) {
    errors.telefoon = 'Telefoon is verplicht';
  }
  if (!fields.emailadres.trim()) {
    errors.emailadres = 'E-mailadres is verplicht';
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
