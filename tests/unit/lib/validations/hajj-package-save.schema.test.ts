import { describe, expect, it } from 'vitest';

import {
  hajjPackageTokenBodySchema,
  hajjPackageUploadSchema,
} from '@/lib/validations/hajj-package-requests.schema';
import { createHajjPackageSaveSchema } from '@/lib/validations/hajj-package-save.schema';

// Card #768: the strict bodies of the personal Hajj package page. The messages are keys below
// hajj.public.package.validation, so a test sees exactly which one a rule uses.

const schema = createHajjPackageSaveSchema((key) => key);

const PACKAGE_ID = '11111111-1111-4111-8111-111111111111';
const PERSON_ID = '22222222-2222-4222-8222-222222222222';
const TOKEN_LENGTH = 64;
const LONGEST_PERSON_KEY = 64;
const TOKEN = 'a'.repeat(TOKEN_LENGTH);

function companion(overrides: Record<string, unknown> = {}) {
  return {
    person_type: 'adult',
    first_name: 'Fatima',
    last_name: 'El Amrani',
    gender: 'female',
    passport_number: 'NX 123456',
    ...overrides,
  };
}

function body(overrides: Record<string, unknown> = {}) {
  return { token: TOKEN, package_id: PACKAGE_ID, companions: [companion()], ...overrides };
}

function issuesOf(input: unknown) {
  const parsed = schema.safeParse(input);
  return parsed.success
    ? []
    : parsed.error.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`);
}

describe('createHajjPackageSaveSchema', () => {
  it('takes the minimum: a package and per traveller name, gender and passport number', () => {
    const parsed = schema.parse(body());
    expect(parsed.companions[0]).toEqual({
      person_type: 'adult',
      first_name: 'Fatima',
      last_name: 'El Amrani',
      gender: 'female',
      passport_number: 'NX123456',
    });
  });

  it('does without a package (step 2), but refuses a blank one', () => {
    expect(issuesOf(body({ package_id: undefined }))).toEqual([]);
    expect(issuesOf(body({ package_id: '' }))).toEqual(['package_id:packageRequired']);
  });

  it('always wants the list of travellers', () => {
    expect(issuesOf({ token: TOKEN, package_id: PACKAGE_ID })).toEqual(['companions:technical']);
  });

  it.each([
    ['first_name', ' ', 'firstNameRequired'],
    ['last_name', undefined, 'lastNameRequired'],
    ['gender', 'x', 'genderInvalid'],
    ['passport_number', '!!', 'passportInvalid'],
  ])('names the traveller field %s that is wrong', (field, value, message) => {
    const input = body({ companions: [companion({ [field]: value })] });
    expect(issuesOf(input)).toEqual([`companions.0.${field}:${message}`]);
  });

  it('allows only adults and children as travellers', () => {
    const input = body({ companions: [companion({ person_type: 'baby' })] });
    expect(issuesOf(input)).toEqual(['companions.0.person_type:technical']);
  });

  it('keeps an absent field absent and a blank one blank', () => {
    const parsed = schema.parse(body({ nusuk_reference: '', address: { city: null } }));
    expect(parsed.nusuk_reference).toBe('');
    expect(parsed.address).toEqual({ city: null });
    expect('room_type' in parsed).toBe(false);
    expect('email' in parsed.companions[0]).toBe(false);
  });

  it('accepts a traveller without e-mail and phone, and refuses a wrong e-mail', () => {
    expect(issuesOf(body({ companions: [companion({ email: '', phone: '' })] }))).toEqual([]);
    expect(issuesOf(body({ companions: [companion({ email: 'fatima' })] }))).toEqual([
      'companions.0.email:emailInvalid',
    ]);
    expect(issuesOf(body({ companions: [companion({ phone: 'abc' })] }))).toEqual([
      'companions.0.phone:phoneInvalid',
    ]);
  });

  it.each(['01-02-1980', '2026-02-30', '2026-13-01'])('refuses the date %s', (date) => {
    const input = body({ main_applicant: { date_of_birth: date } });
    expect(issuesOf(input)).toEqual(['main_applicant.date_of_birth:dateInvalid']);
  });

  it('writes country codes in capitals', () => {
    const parsed = schema.parse(
      body({ main_applicant: { nationality: 'nl' }, address: { country_code: 'be' } }),
    );
    expect(parsed.main_applicant).toEqual({ nationality: 'NL' });
    expect(parsed.address).toEqual({ country_code: 'BE' });
    expect(issuesOf(body({ main_applicant: { nationality: 'NLD' } }))).toEqual([
      'main_applicant.nationality:countryInvalid',
    ]);
  });

  it('takes a passport number of the main applicant, blank only when kept for later', () => {
    const main = (passport_number: unknown, submit?: boolean) =>
      body({ main_applicant: { passport_number }, ...(submit === undefined ? {} : { submit }) });
    const refused = ['main_applicant.passport_number:passportInvalid'];

    expect(schema.parse(main('nx 123456')).main_applicant).toEqual({ passport_number: 'NX123456' });
    expect(issuesOf(main(''))).toEqual(refused);
    expect(issuesOf(main('!!'))).toEqual(refused);
    expect(issuesOf(body({ main_applicant: {} }))).toEqual([]);
    const { package_id: _package, ...later } = main('', false) as Record<string, unknown>;
    expect(schema.parse(later).main_applicant).toEqual({ passport_number: null });
  });

  it.each([
    ['the body', body({ draft_id: PERSON_ID })],
    ['the main applicant', body({ main_applicant: { first_name: 'Yusuf' } })],
    ['a traveller', body({ companions: [companion({ sort_order: 3 })] })],
    ['the address', body({ address: { province: 'x' } })],
    ['the emergency contact', body({ emergency: { email: 'x@example.test' } })],
  ])('is strict about unknown keys in %s', (_where, input) => {
    expect(schema.safeParse(input).success).toBe(false);
  });

  it('refuses a room type that does not exist', () => {
    expect(issuesOf(body({ room_type: '5-persoons' }))).toEqual(['room_type:technical']);
  });

  it('refuses more travellers than a season can hold', () => {
    const companions = Array.from({ length: 50 }, () => companion());
    expect(issuesOf(body({ companions }))).toEqual(['companions:companionMaximum']);
  });
});

describe('the token and upload bodies', () => {
  it('takes only a token', () => {
    expect(hajjPackageTokenBodySchema.parse({ token: ` ${TOKEN} ` })).toEqual({ token: TOKEN });
    expect(hajjPackageTokenBodySchema.safeParse({ token: TOKEN, x: 1 }).success).toBe(false);
    expect(hajjPackageTokenBodySchema.safeParse({ token: '' }).success).toBe(false);
  });

  const file = new File(['x'], 'x.jpg');
  const upload = { token: TOKEN, person_key: PERSON_ID, kind: 'passport', file };

  it('takes the fields of one upload', () => {
    expect(hajjPackageUploadSchema.safeParse(upload).success).toBe(true);
    expect(hajjPackageUploadSchema.safeParse({ ...upload, kind: 'visa' }).success).toBe(false);
    expect(hajjPackageUploadSchema.safeParse({ ...upload, file: 'x' }).success).toBe(false);
    expect(hajjPackageUploadSchema.safeParse({ ...upload, extra: 'x' }).success).toBe(false);
  });

  it.each(['.', '..', 'a/b', 'a b', '', 'x'.repeat(LONGEST_PERSON_KEY + 1)])(
    'refuses the person key "%s"',
    (key) => {
      expect(hajjPackageUploadSchema.safeParse({ ...upload, person_key: key }).success).toBe(false);
    },
  );
});
