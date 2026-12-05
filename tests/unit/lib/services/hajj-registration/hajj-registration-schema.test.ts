import { describe, expect, it } from 'vitest';

import {
  type HajjRegistrationRules,
  parseHajjRegistration,
  toFieldErrors,
} from '@/lib/validations/hajj-registration-rules';

import {
  HAJJ_REQUIRED_RULES,
  hajjFamilyPayload,
} from '../../../../stubs/hajj-registration-payload';

// Card #683: the zod schema plus the season and family rules of the public pre-registration.

function errorsOf(body: unknown, rules: HajjRegistrationRules = HAJJ_REQUIRED_RULES) {
  const result = parseHajjRegistration(body, rules);
  return result.success ? {} : toFieldErrors(result.issues);
}

function withPerson(index: number, change: Record<string, unknown>) {
  const payload = hajjFamilyPayload();
  payload.persons[index] = { ...payload.persons[index], ...change };
  return payload;
}

describe('parseHajjRegistration', () => {
  it('accepts a family of two adults, a child and a baby', () => {
    const result = parseHajjRegistration(hajjFamilyPayload(), HAJJ_REQUIRED_RULES);
    expect(result.success).toBe(true);
  });

  it('normalises the passport number and lower-cases e-mails', () => {
    const payload = withPerson(0, { passport_number: 'nx 001 234' });
    payload.contact.email = 'Hoofd@Example.COM';
    const result = parseHajjRegistration(payload, HAJJ_REQUIRED_RULES);
    expect(result.success && result.data.persons[0].passport_number).toBe('NX001234');
    expect(result.success && result.data.contact.email).toBe('hoofd@example.com');
  });

  it('requires the address and the emergency contact', () => {
    const payload = hajjFamilyPayload();
    payload.address.street = ' ';
    payload.emergency.phone = '';
    const errors = errorsOf(payload);
    expect(errors['address.street']).toBe('Vul de straat in.');
    expect(errors['emergency.phone']).toBeDefined();
  });

  it('requires e-mail, mobile and Nusuk e-mail of every adult', () => {
    const errors = errorsOf(withPerson(1, { email: null, phone: '', nusuk_account_email: null }));
    expect(Object.keys(errors)).toEqual(
      expect.arrayContaining([
        'persons.1.email',
        'persons.1.phone',
        'persons.1.nusuk_account_email',
      ]),
    );
  });

  it('does not ask a child for contact details', () => {
    expect(errorsOf(hajjFamilyPayload())['persons.2.email']).toBeUndefined();
  });

  it('requires both documents when the season says required', () => {
    const errors = errorsOf(withPerson(2, { passport_path: null, photo_path: null }));
    expect(errors['persons.2.passport_path']).toBe(
      'Voeg de foto van het paspoort van Reiziger2 toe.',
    );
    expect(errors['persons.2.photo_path']).toBe('Voeg de pasfoto van Reiziger2 toe.');
  });

  it('lets an optional document be missing', () => {
    const rules = { ...HAJJ_REQUIRED_RULES, photoRequirement: 'optional' } as const;
    expect(errorsOf(withPerson(2, { photo_path: null }), rules)).toEqual({});
  });

  it('refuses a document the season hides', () => {
    const rules = { ...HAJJ_REQUIRED_RULES, passportCopyRequirement: 'hidden' } as const;
    expect(errorsOf(hajjFamilyPayload(), rules)['persons.0.passport_path']).toBe(
      'Dit document wordt niet gevraagd.',
    );
  });

  it('refuses the same passport number twice in one family', () => {
    const errors = errorsOf(withPerson(1, { passport_number: 'NX0001234' }));
    expect(errors['persons.1.passport_number']).toMatch(/al ingevuld/);
  });

  it('refuses the same Nusuk e-mail for two adults', () => {
    const errors = errorsOf(withPerson(1, { nusuk_account_email: 'HOOFD@example.com' }));
    expect(errors['persons.1.nusuk_account_email']).toMatch(/eigen Nusuk-account/);
  });

  it('refuses more persons than the season allows', () => {
    expect(
      errorsOf(hajjFamilyPayload(), { ...HAJJ_REQUIRED_RULES, maxPersons: 3 }).persons,
    ).toMatch(/maximaal 3/);
  });

  it('needs exactly one adult main applicant', () => {
    expect(errorsOf(withPerson(1, { is_main_applicant: true })).persons).toBe(
      'De hoofdaanmelder moet een volwassene zijn.',
    );
  });

  it('needs consent and a real, past date of birth', () => {
    const payload = withPerson(2, { date_of_birth: '2015-02-30' });
    const errors = errorsOf({ ...payload, consent: false });
    expect(errors.consent).toBeDefined();
    expect(errors['persons.2.date_of_birth']).toBe('Vul een geldige geboortedatum in.');
    expect(
      errorsOf(withPerson(2, { date_of_birth: '2999-01-01' }))['persons.2.date_of_birth'],
    ).toBe('De geboortedatum ligt in de toekomst.');
  });
});
