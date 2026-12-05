import { describe, expect, it } from 'vitest';

import {
  computeRegistrationWarnings,
  hasShortPassport,
  isBelowMinimumAge,
  requiredPassportExpiryIso,
} from '@/lib/services/hajj-registration/registration-warnings';

// Card #683: non-blocking warnings (passport under 6 months after arrival, age under min_age).

const SEASON = { expectedStartDate: '2027-05-01', minAge: 18 };

describe('registration warnings', () => {
  it('needs a passport valid until after six months past the start date', () => {
    expect(requiredPassportExpiryIso('2027-05-01')).toBe('2027-11-01');
    expect(hasShortPassport('2027-10-31', '2027-05-01')).toBe(true);
    expect(hasShortPassport('2028-01-01', '2027-05-01')).toBe(false);
  });

  it('ignores a date that is not a real calendar date', () => {
    expect(hasShortPassport('2027-02-30', '2027-05-01')).toBe(false);
  });

  it('counts the age on the start date and skips a season without a minimum', () => {
    expect(isBelowMinimumAge('2009-05-02', SEASON)).toBe(true);
    expect(isBelowMinimumAge('2009-05-01', SEASON)).toBe(false);
    expect(isBelowMinimumAge('2020-01-01', { ...SEASON, minAge: null })).toBe(false);
  });

  it('lists every warning with the person key and a Dutch message', () => {
    const warnings = computeRegistrationWarnings(
      [
        {
          person_key: 0,
          first_name: 'Amina',
          date_of_birth: '1980-01-01',
          passport_expiry_date: '2027-06-01',
        },
        {
          person_key: 1,
          first_name: 'Yusuf',
          date_of_birth: '2015-01-01',
          passport_expiry_date: '2030-01-01',
        },
      ],
      SEASON,
    );
    expect(warnings.map((warning) => [warning.person_key, warning.kind])).toEqual([
      [0, 'passport'],
      [1, 'age'],
    ]);
    expect(warnings[0].message).toContain('Het paspoort van Amina');
    expect(warnings[1].message).toContain('jonger dan 18 jaar');
  });
});
