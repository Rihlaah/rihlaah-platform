import { describe, expect, it } from 'vitest';

import { DUTCH_VALIDATION } from '@/lib/validations/hajj-registration-dutch';
import {
  type HajjRegistrationRules,
  parseHajjRegistration,
  toFieldErrors,
} from '@/lib/validations/hajj-registration-rules';

import { HAJJ_REQUIRED_RULES, hajjShortPayload } from '../../../../stubs/hajj-registration-payload';

// Card #683 (round 2): the zod schema plus the season rules of the short public pre-registration.

function errorsOf(body: unknown, rules: HajjRegistrationRules = HAJJ_REQUIRED_RULES) {
  const result = parseHajjRegistration(body, rules, DUTCH_VALIDATION);
  return result.success ? {} : toFieldErrors(result.issues);
}

const DUTCH_OR_EMPTY = /^(|.*\b(Vul|Kies|Geef|Deze|U kunt|Voeg|Dit)\b.*)$/;

describe('parseHajjRegistration', () => {
  it('accepts the main booker with two co-travellers', () => {
    expect(
      parseHajjRegistration(hajjShortPayload(), HAJJ_REQUIRED_RULES, DUTCH_VALIDATION).success,
    ).toBe(true);
  });

  it('normalises the passport number and lower-cases the e-mail', () => {
    const result = parseHajjRegistration(
      hajjShortPayload({ passport_number: 'nx 001 1234', email: 'Hoofd@Example.COM' }),
      HAJJ_REQUIRED_RULES,
      DUTCH_VALIDATION,
    );
    expect(result.success && result.data.passport_number).toBe('NX0011234');
    expect(result.success && result.data.email).toBe('hoofd@example.com');
  });

  it('drops every field of the old family wizard', () => {
    const result = parseHajjRegistration(
      hajjShortPayload({ date_of_birth: '1980-01-01', address: { city: 'Utrecht' }, persons: [] }),
      HAJJ_REQUIRED_RULES,
      DUTCH_VALIDATION,
    );
    expect(result.success && Object.keys(result.data)).not.toContain('date_of_birth');
    expect(result.success && Object.keys(result.data)).not.toContain('address');
  });

  it('requires every field of the short form', () => {
    const empty = {
      first_name: '',
      last_name: '',
      gender: '',
      email: '',
      phone: '',
      passport_number: '',
      companion_count: 0,
      consent: false,
    };
    expect(Object.keys(errorsOf(empty))).toEqual([
      'first_name',
      'last_name',
      'gender',
      'email',
      'phone',
      'passport_number',
      'consent',
    ]);
  });

  it('answers in Dutch, also for a body of the wrong shape', () => {
    const messages = [
      ...Object.values(errorsOf(null)),
      ...Object.values(errorsOf({ first_name: 1, companion_count: '2', draft_id: 'x' })),
    ];
    expect(messages.length).toBeGreaterThan(0);
    messages.forEach((message) => expect(message).toMatch(DUTCH_OR_EMPTY));
    expect(messages.join(' ')).not.toMatch(/Invalid|expected|received/);
  });

  it('refuses an invalid e-mail and phone number', () => {
    const errors = errorsOf(hajjShortPayload({ email: 'geen-mail', phone: 'abc' }));
    expect(errors.email).toBe('Vul een geldig e-mailadres in.');
    expect(errors.phone).toMatch(/telefoonnummer/);
  });

  it.each([-1, '1.5', '2', null])('refuses %s co-travellers', (count) => {
    expect(errorsOf(hajjShortPayload({ companion_count: count })).companion_count).toBeDefined();
  });

  it('allows at most max_persons - 1 co-travellers', () => {
    const rules = { ...HAJJ_REQUIRED_RULES, maxPersons: 3 };
    expect(errorsOf(hajjShortPayload({ companion_count: 2 }), rules)).toEqual({});
    expect(errorsOf(hajjShortPayload({ companion_count: 3 }), rules)).toEqual({
      companion_count: 'Je kunt met maximaal 2 medereizigers aanmelden.',
    });
    expect(
      errorsOf(hajjShortPayload({ companion_count: 1 }), { ...rules, maxPersons: 1 })
        .companion_count,
    ).toBe('Voor dit seizoen meld je alleen jezelf aan.');
  });

  it('requires both documents when the season says required', () => {
    const errors = errorsOf(hajjShortPayload({ passport_path: null, photo_path: null }));
    expect(errors).toEqual({
      photo_path: 'Voeg je pasfoto toe.',
      passport_path: 'Voeg de foto van je paspoort toe.',
    });
  });

  it('lets an optional document be missing and refuses a hidden one', () => {
    const optional = { ...HAJJ_REQUIRED_RULES, passportCopyRequirement: 'optional' as const };
    expect(errorsOf(hajjShortPayload({ passport_path: null }), optional)).toEqual({});
    const hidden = { ...HAJJ_REQUIRED_RULES, photoRequirement: 'hidden' as const };
    expect(errorsOf(hajjShortPayload(), hidden).photo_path).toBe(
      'Dit document wordt niet gevraagd.',
    );
  });
});
