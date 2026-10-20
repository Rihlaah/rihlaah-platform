import { describe, expect, it } from 'vitest';

import { validatePilgrimIdentity } from '@/lib/validations/pilgrim-form';

const VALID = { first_name: 'Amina', last_name: 'Jansen', date_of_birth: '1990-01-01' };
const MAX_NAME_LENGTH = 100;

describe('validatePilgrimIdentity', () => {
  it('accepts a normal pilgrim', () => {
    expect(validatePilgrimIdentity(VALID)).toBeNull();
  });

  it('accepts a leap day birth date', () => {
    expect(validatePilgrimIdentity({ ...VALID, date_of_birth: '2024-02-29' })).toBeNull();
  });

  it('accepts a missing birth date', () => {
    expect(validatePilgrimIdentity({ ...VALID, date_of_birth: '' })).toBeNull();
  });

  it('refuses a birth date in the future', () => {
    expect(validatePilgrimIdentity({ ...VALID, date_of_birth: '2999-01-01' })).toBe(
      'Geboortedatum kan niet in de toekomst liggen',
    );
  });

  it('accepts a first name of exactly 100 characters', () => {
    expect(
      validatePilgrimIdentity({ ...VALID, first_name: 'A'.repeat(MAX_NAME_LENGTH) }),
    ).toBeNull();
  });

  it('refuses a first name over 100 characters', () => {
    const tooLong = 'A'.repeat(MAX_NAME_LENGTH + 1);

    expect(validatePilgrimIdentity({ ...VALID, first_name: tooLong })).toBe(
      'Voornaam mag maximaal 100 tekens bevatten',
    );
  });

  it('refuses a last name over 100 characters', () => {
    const tooLong = 'A'.repeat(MAX_NAME_LENGTH + 1);

    expect(validatePilgrimIdentity({ ...VALID, last_name: tooLong })).toBe(
      'Achternaam mag maximaal 100 tekens bevatten',
    );
  });
});
