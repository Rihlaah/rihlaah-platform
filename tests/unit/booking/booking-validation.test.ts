import { describe, expect, it } from 'vitest';

import {
  validateBookingForm,
  validatePostalCode,
  type ValidationFields,
} from '@/app/(public)/book/[orgSlug]/[tripSlug]/bookingValidation';

function emptyFields(overrides: Partial<ValidationFields> = {}): ValidationFields {
  return {
    aanhef: '',
    first_name: '',
    last_name: '',
    address: '',
    postal_code: '',
    city: '',
    land: '',
    date_of_birth: '',
    phone: '',
    emailadres: '',
    termsAccepted: false,
    ...overrides,
  };
}

describe('validateBookingForm', () => {
  it('uses Dutch field labels in required-field errors', () => {
    const errors = validateBookingForm(emptyFields());

    expect(errors.first_name).toBe('Voornaam is verplicht');
    expect(errors.last_name).toBe('Achternaam is verplicht');
    expect(errors.address).toBe('Adres is verplicht');
    expect(errors.postal_code).toBe('Postcode is verplicht');
    expect(errors.city).toBe('Stad is verplicht');
    expect(errors.date_of_birth).toBe('Geboortedatum is verplicht');
    expect(errors.phone).toBe('Telefoon is verplicht');
  });

  it('contains no untranslated English field names in any error message', () => {
    const errors = validateBookingForm(emptyFields());
    const englishNames = /FirstName|LastName|Address|PostalCode|City|DateOfBirth|Phone/;

    for (const message of Object.values(errors)) {
      expect(message).not.toMatch(englishNames);
    }
  });
});

describe('validatePostalCode', () => {
  it('returns a Dutch-labeled format error for invalid Dutch postal codes', () => {
    expect(validatePostalCode('123', 'Nederland')).toBe(
      'Postcode moet het formaat 1234 AB hebben (Nederland)',
    );
  });

  it('returns a Dutch-labeled format error for invalid Belgian postal codes', () => {
    expect(validatePostalCode('12A', 'België')).toBe(
      'Postcode moet het formaat 1234 hebben (België)',
    );
  });

  it('accepts valid Dutch and Belgian postal codes', () => {
    expect(validatePostalCode('1234 AB', 'Nederland')).toBeNull();
    expect(validatePostalCode('1234AB', 'NL')).toBeNull();
    expect(validatePostalCode('1234', 'BE')).toBeNull();
  });
});
