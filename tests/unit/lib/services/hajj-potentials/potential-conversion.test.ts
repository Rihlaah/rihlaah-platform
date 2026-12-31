import { describe, expect, it } from 'vitest';

import { parsePotentialRegistration } from '@/lib/services/hajj-potentials/potential-conversion';
import { NO_HAJJ_FEATURES } from '@/lib/types/hajj-season-features';

import type { HajjRegistrationRules } from '@/lib/validations/hajj-registration-rules';

// Card #860: what a potential turns into when the organiser moves it to the registrations.

const DRAFT = '11111111-1111-4111-8111-111111111111';
const PASSPORT = `drafts/hajj/${DRAFT}/0/passport_1.jpg`;
const PHOTO = `drafts/hajj/${DRAFT}/0/pasfoto_1.png`;

const RULES: HajjRegistrationRules & { features: typeof NO_HAJJ_FEATURES } = {
  maxPersons: 4,
  passportCopyRequirement: 'required',
  photoRequirement: 'required',
  features: NO_HAJJ_FEATURES,
  customQuestions: [],
};

const FIELDS = {
  first_name: 'Anass',
  last_name: 'Bakkali',
  gender: 'male',
  email: 'Anass@Example.com',
  phone: '0612345678',
  passport_number: 'nx 123 4567',
};

const parse = (overrides: Record<string, unknown> = {}, rules = RULES) =>
  parsePotentialRegistration(
    {
      fields: { ...FIELDS, ...overrides },
      draftId: DRAFT,
      photoPath: null,
      passportPath: null,
    },
    rules,
  );

describe('parsePotentialRegistration', () => {
  it('needs no photo, even when the season requires one', () => {
    const result = parse();

    expect(result.success && result.data).toMatchObject({
      email: 'anass@example.com',
      phone: '+31612345678',
      passport_number: 'NX1234567',
      companion_count: 0,
      consent: true,
    });
  });

  it.each([undefined, null, '', '  '])('needs no passport number (%j)', (passport_number) => {
    const result = parse({ passport_number });

    expect(result.success && result.data.passport_number).toBeNull();
  });

  it('refuses a passport number that is not one', () => {
    const result = parse({ passport_number: '12' });

    expect(!result.success && result.fields).toEqual(['passport_number']);
  });

  it("keeps the photos of the potential's own draft only", () => {
    const own = parsePotentialRegistration(
      { fields: FIELDS, draftId: DRAFT, photoPath: PHOTO, passportPath: PASSPORT },
      RULES,
    );
    const foreign = parsePotentialRegistration(
      {
        fields: FIELDS,
        draftId: DRAFT,
        photoPath: 'drafts/hajj/other/0/pasfoto_1.png',
        passportPath: null,
      },
      RULES,
    );

    expect(own.success && own.data).toMatchObject({ photo_path: PHOTO, passport_path: PASSPORT });
    expect(foreign.success && foreign.data.photo_path).toBeUndefined();
  });

  it('leaves out a photo the season no longer asks', () => {
    const result = parsePotentialRegistration(
      { fields: FIELDS, draftId: DRAFT, photoPath: PHOTO, passportPath: null },
      { ...RULES, photoRequirement: 'hidden' as const },
    );

    expect(result.success && result.data.photo_path).toBeUndefined();
  });

  it('drops the answers of features that are off now', () => {
    const result = parse({
      registered_for: 'other',
      contact_first_name: 'X',
      nusuk_status: 'yes',
      news_mail: true,
      custom_answers: { gone: 'x' },
    });

    expect(result.success).toBe(true);
    expect(result.success && result.data).not.toHaveProperty('nusuk_status');
    expect(result.success && result.data).not.toHaveProperty('registered_for');
    expect(result.success && result.data.custom_answers).toBeUndefined();
  });

  it('names every field that is missing or wrong', () => {
    const rules = {
      ...RULES,
      customQuestions: [{ id: 'q1', label: 'Diet', kind: 'text' as const, required: true }],
    };

    const result = parse({ first_name: '', email: 'no', gender: null }, rules);

    expect(!result.success && result.fields.sort()).toEqual(['email', 'first_name', 'gender']);
    const custom = parse({}, rules);
    expect(!custom.success && custom.fields).toEqual(['custom_answers.q1']);
  });
});
