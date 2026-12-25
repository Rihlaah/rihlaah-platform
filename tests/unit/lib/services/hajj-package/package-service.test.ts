import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  openHajjPackage,
  reportHajjNoPackage,
  saveHajjPackage,
} from '@/lib/services/hajj-package/package-service';
import { createHajjPackageSaveSchema } from '@/lib/validations/hajj-package-save.schema';

import {
  CHILD_PERSON_ID,
  convertedRegistration,
  fakePackageDb,
  openRegistration,
  PACKAGE_DRAFT_ID,
  PACKAGE_ID,
  PACKAGE_ORG_ID,
  PACKAGE_REGISTRATION_ID,
  PACKAGE_SEASON_ID,
  PACKAGE_TOKEN,
} from '../../../../stubs/hajj-package';

// Card #768: the one service behind the platform's and the client sites' package routes. It talks
// to the service-role functions; nothing about storage or internal ids of the registration leaves it.

const mocks = vi.hoisted(() => ({ db: null as unknown }));

vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => mocks.db }));

let db: ReturnType<typeof fakePackageDb>;
let logged: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  db = fakePackageDb();
  mocks.db = db.client;
  logged = vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  logged.mockRestore();
});

const schema = createHajjPackageSaveSchema((key) => key);

function save(overrides: Record<string, unknown> = {}) {
  return schema.parse({
    token: PACKAGE_TOKEN,
    package_id: PACKAGE_ID,
    companions: [],
    ...overrides,
  });
}

const PATH_PREFIX = `drafts/hajj/${PACKAGE_DRAFT_ID}`;

describe('openHajjPackage', () => {
  it('returns the registration with its season and organization', async () => {
    const outcome = await openHajjPackage(PACKAGE_TOKEN);
    expect(outcome).toMatchObject({
      ok: true,
      value: {
        state: 'open',
        season: { slug: 'hadj-2027', label: 'Hadj 2027', max_persons: 4 },
        organization: { name: 'Acme Reizen', email: 'info@acme.test', phone: '020 1234567' },
        registration: { registration_number: 'HAJJ-2027-00984', status: 'new' },
        missing: [{ code: 'PACKAGE_MISSING' }],
      },
    });
    expect(db.callsOf('rpc_get_hajj_registration_by_token')).toEqual([{ p_token: PACKAGE_TOKEN }]);
  });

  it('keeps the draft id, internal ids and storage paths on the server', async () => {
    const withPath = openRegistration();
    db.answer('rpc_get_hajj_registration_by_token', {
      data: {
        ...withPath,
        registration: { ...withPath.registration, nusuk_confirmation_path: `${PATH_PREFIX}/x.pdf` },
        persons: [{ ...withPath.persons[0], passport_path: `${PATH_PREFIX}/0/passport_1.jpg` }],
      },
    });
    const outcome = await openHajjPackage(PACKAGE_TOKEN);
    const text = JSON.stringify(outcome);
    for (const secret of [
      PACKAGE_DRAFT_ID,
      PACKAGE_REGISTRATION_ID,
      PACKAGE_ORG_ID,
      PACKAGE_SEASON_ID,
      'drafts/',
      PACKAGE_TOKEN,
    ]) {
      expect(text).not.toContain(secret);
    }
  });

  it('shows only the number and the trip after the conversion', async () => {
    db.answer('rpc_get_hajj_registration_by_token', { data: convertedRegistration() });
    const outcome = await openHajjPackage(PACKAGE_TOKEN);
    expect(outcome.ok && outcome.value).toEqual({
      state: 'converted',
      registration_number: 'HAJJ-2027-00984',
      trip: { name: 'Hadj 2027', start_date: '2027-05-10', end_date: '2027-06-02' },
      season: expect.objectContaining({ slug: 'hadj-2027' }),
      organization: expect.objectContaining({ name: 'Acme Reizen' }),
    });
  });

  it('answers NOT_FOUND for a token that does not work', async () => {
    db.refuse('rpc_get_hajj_registration_by_token', 'TOKEN_INVALID');
    expect(await openHajjPackage(PACKAGE_TOKEN)).toEqual({
      ok: false,
      refusal: { code: 'NOT_FOUND', reason: 'notFound' },
    });
  });

  it('knows only the registrations of the organization that asks', async () => {
    const own = await openHajjPackage(PACKAGE_TOKEN, { organizationId: PACKAGE_ORG_ID });
    expect(own.ok).toBe(true);
    const other = await openHajjPackage(PACKAGE_TOKEN, { organizationId: 'another' });
    expect(other).toMatchObject({ ok: false, refusal: { code: 'NOT_FOUND' } });
  });

  it('never claims "complete" when the missing list is not visible', async () => {
    db.answer('rpc_get_hajj_registration_by_token', { data: openRegistration({ missing: null }) });
    await expect(openHajjPackage(PACKAGE_TOKEN)).rejects.toThrow();
  });

  it('throws on a failed read, without the token in the log or the error', async () => {
    db.refuse('rpc_get_hajj_registration_by_token', `bad token ${PACKAGE_TOKEN}`, 'XX000');
    const failure = await openHajjPackage(PACKAGE_TOKEN).catch((error: unknown) => error);
    expect(String(failure)).not.toContain(PACKAGE_TOKEN);
    expect(JSON.stringify(logged.mock.calls)).not.toContain(PACKAGE_TOKEN);
    expect(logged).toHaveBeenCalled();
  });
});

describe('saveHajjPackage', () => {
  it('sends the body without the token, keeping absent fields absent', async () => {
    const outcome = await saveHajjPackage(save({ room_type: '2-persoons', nusuk_reference: '' }));
    expect(outcome.ok).toBe(true);
    expect(db.callsOf('rpc_submit_hajj_package')).toEqual([
      {
        p_token: PACKAGE_TOKEN,
        p_payload: {
          package_id: PACKAGE_ID,
          room_type: '2-persoons',
          nusuk_reference: '',
          companions: [],
        },
      },
    ]);
  });

  it('turns the upload references into paths of the registration’s own folder', async () => {
    const input = save({
      nusuk_confirmation_path: 'main/nusuk_confirmation_1.pdf',
      main_applicant: { passport_path: 'main/passport_2.jpg', photo_path: '' },
      companions: [
        {
          id: CHILD_PERSON_ID,
          person_type: 'child',
          first_name: 'Aya',
          last_name: 'El Amrani',
          gender: 'female',
          passport_number: 'NY987654',
          photo_path: `${CHILD_PERSON_ID}/pasfoto_3.png`,
        },
      ],
    });
    await saveHajjPackage(input);
    const [call] = db.callsOf('rpc_submit_hajj_package');
    expect(call.p_payload).toMatchObject({
      nusuk_confirmation_path: `${PATH_PREFIX}/main/nusuk_confirmation_1.pdf`,
      main_applicant: { passport_path: `${PATH_PREFIX}/main/passport_2.jpg` },
      companions: [{ photo_path: `${PATH_PREFIX}/${CHILD_PERSON_ID}/pasfoto_3.png` }],
    });
    expect(call.p_payload).not.toHaveProperty('main_applicant.photo_path');
  });

  it.each([
    ['nusuk_confirmation_path', '../x/nusuk_confirmation_1.pdf'],
    ['nusuk_confirmation_path', '../nusuk_confirmation_1.pdf'],
    ['nusuk_confirmation_path', `${PATH_PREFIX}/main/nusuk_confirmation_1.pdf`],
    ['nusuk_confirmation_path', 'main/passport_1.jpg'],
    ['nusuk_confirmation_path', 'main/nusuk_confirmation_1.exe'],
  ])('refuses the reference %s = %s', async (field, value) => {
    const outcome = await saveHajjPackage(save({ [field]: value }));
    expect(outcome).toEqual({
      ok: false,
      refusal: { code: 'INVALID', reason: 'documentPath', field },
    });
    expect(db.callsOf('rpc_submit_hajj_package')).toEqual([]);
  });

  it('refuses a reference of another kind for a passport', async () => {
    const outcome = await saveHajjPackage(
      save({ main_applicant: { passport_path: 'main/pasfoto_1.png' } }),
    );
    expect(outcome).toMatchObject({
      ok: false,
      refusal: { reason: 'documentPath', field: 'main_applicant.passport_path' },
    });
  });

  it('refuses a reference while the registration has no upload folder yet', async () => {
    db.answer('rpc_get_hajj_registration_by_token', {
      data: openRegistration({ registration: { draft_id: null } }),
    });
    const outcome = await saveHajjPackage(
      save({ nusuk_confirmation_path: 'main/nusuk_confirmation_1.pdf' }),
    );
    expect(outcome).toMatchObject({ ok: false, refusal: { reason: 'documentPath' } });
  });

  it('does not write for a converted registration or another organization', async () => {
    db.answer('rpc_get_hajj_registration_by_token', { data: convertedRegistration() });
    expect(await saveHajjPackage(save())).toEqual({
      ok: false,
      refusal: { code: 'REGISTRATION_CONVERTED', reason: 'converted' },
    });
    db.answer('rpc_get_hajj_registration_by_token', { data: openRegistration() });
    const foreign = await saveHajjPackage(save(), { organizationId: 'another' });
    expect(foreign).toMatchObject({ ok: false, refusal: { code: 'NOT_FOUND' } });
    expect(db.callsOf('rpc_submit_hajj_package')).toEqual([]);
  });

  it.each([
    ['TOKEN_INVALID', 'NOT_FOUND', 'notFound', undefined],
    ['REGISTRATION_CONVERTED', 'REGISTRATION_CONVERTED', 'converted', undefined],
    ['INVALID_PAYLOAD', 'INVALID', 'invalid', undefined],
    ['PACKAGE_NOT_FOUND', 'INVALID', 'packageGone', 'package_id'],
    ['INVALID_ROOM_TYPE', 'INVALID', 'roomType', 'room_type'],
    ['INVALID_PERSON_TYPE', 'INVALID', 'personType', 'companions'],
    ['TOO_MANY_PERSONS', 'INVALID', 'tooManyPersons', 'companions'],
    ['INVALID_DOCUMENT_PATH', 'INVALID', 'documentPath', undefined],
    ['DUPLICATE_PASSPORT', 'DUPLICATE', 'duplicatePassport', 'passport_number'],
    ['DUPLICATE_NUSUK_EMAIL', 'DUPLICATE', 'duplicateNusukEmail', 'nusuk_account_email'],
  ])('maps %s of the database', async (message, code, reason, field) => {
    db.refuse('rpc_submit_hajj_package', message);
    expect(await saveHajjPackage(save())).toEqual({
      ok: false,
      refusal: { code, reason, ...(field ? { field } : {}) },
    });
  });

  it('throws on an unknown database error', async () => {
    db.refuse('rpc_submit_hajj_package', 'deadlock detected', '40P01');
    await expect(saveHajjPackage(save())).rejects.toThrow();
  });
});

describe('step 2 without a package', () => {
  const details = (overrides: Record<string, unknown> = {}) =>
    schema.parse({ token: PACKAGE_TOKEN, companions: [], ...overrides });

  it('goes to the details function with the submit flag, not to the old save', async () => {
    await saveHajjPackage(details({ submit: false }));
    expect(db.callsOf('rpc_submit_hajj_details')).toEqual([
      { p_token: PACKAGE_TOKEN, p_payload: { submit: false, companions: [] } },
    ]);
    expect(db.callsOf('rpc_submit_hajj_package')).toEqual([]);
  });
});

describe('reportHajjNoPackage', () => {
  it('reports it and returns the registration', async () => {
    db.answer('rpc_report_hajj_no_package', {
      data: openRegistration({ registration: { status: 'no_package' } }),
    });
    const outcome = await reportHajjNoPackage(PACKAGE_TOKEN);
    expect(outcome).toMatchObject({
      ok: true,
      value: { registration: { status: 'no_package' } },
    });
    expect(db.callsOf('rpc_report_hajj_no_package')).toEqual([{ p_token: PACKAGE_TOKEN }]);
  });

  it('refuses a converted registration and another organization before writing', async () => {
    db.answer('rpc_get_hajj_registration_by_token', { data: convertedRegistration() });
    expect(await reportHajjNoPackage(PACKAGE_TOKEN)).toMatchObject({
      refusal: { code: 'REGISTRATION_CONVERTED' },
    });
    db.answer('rpc_get_hajj_registration_by_token', { data: openRegistration() });
    expect(await reportHajjNoPackage(PACKAGE_TOKEN, { organizationId: 'x' })).toMatchObject({
      refusal: { code: 'NOT_FOUND' },
    });
    expect(db.callsOf('rpc_report_hajj_no_package')).toEqual([]);
  });
});
