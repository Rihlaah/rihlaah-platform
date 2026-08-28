import { describe, expect, it } from 'vitest';

import {
  normalizePostalCode,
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

  // TC-BOOK-002: all 10 REQUIRED_FIELD_RULES keys plus the terms checkbox
  // must each surface their own error on a fully empty form.
  it('reports an error for all 10 required fields plus terms on an empty form', () => {
    const errors = validateBookingForm(emptyFields());

    const requiredKeys = [
      'aanhef',
      'first_name',
      'last_name',
      'address',
      'postal_code',
      'city',
      'land',
      'date_of_birth',
      'phone',
      'emailadres',
    ];
    for (const key of requiredKeys) {
      expect(errors[key]).toBeTruthy();
    }
    expect(errors.terms).toBe('U moet akkoord gaan met de algemene voorwaarden');
    expect(Object.keys(errors).length).toBeGreaterThanOrEqual(requiredKeys.length + 1);
  });

  it('reports no errors when the form is fully and validly filled in', () => {
    const errors = validateBookingForm({
      aanhef: 'heer',
      first_name: 'Ahmed',
      last_name: 'Al-Rashid',
      address: 'Teststraat 1',
      postal_code: '1234 AB',
      city: 'Amsterdam',
      land: 'Nederland',
      date_of_birth: '1990-01-01',
      phone: '0612345678',
      emailadres: 'ahmed@example.com',
      termsAccepted: true,
    });

    expect(Object.keys(errors)).toHaveLength(0);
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

  // TC-BOOK-003: case-insensitive country match ('NL' vs 'Nederland') and a
  // 5-digit Belgian code is rejected (BE postal codes are always 4 digits).
  it('is case-insensitive on the country name', () => {
    expect(validatePostalCode('1234 AB', 'nederland')).toBeNull();
    expect(validatePostalCode('1234', 'be')).toBeNull();
  });

  it('rejects a 5-digit Belgian postal code', () => {
    expect(validatePostalCode('12345', 'België')).not.toBeNull();
  });

  it('does not validate postal codes for countries other than NL/BE', () => {
    expect(validatePostalCode('SW1A 1AA', 'Engeland')).toBeNull();
    expect(validatePostalCode('anything', 'Duitsland')).toBeNull();
  });
});

describe('normalizePostalCode', () => {
  it('inserts a space between the digits and letters for a spaceless NL code', () => {
    expect(normalizePostalCode('1234AB')).toBe('1234 AB');
  });

  it('leaves an already-spaced NL code unchanged', () => {
    expect(normalizePostalCode('1234 AB')).toBe('1234 AB');
  });

  it('leaves a non-NL-shaped value unchanged', () => {
    expect(normalizePostalCode('1000')).toBe('1000');
  });
});
