// @vitest-environment node
import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  convertedRegistration,
  fakePackageDb,
  openRegistration,
  PACKAGE_DRAFT_ID,
  PACKAGE_ID,
  PACKAGE_TOKEN,
} from '../../stubs/hajj-package';
import { fakePdf } from '../../unit/lib/hajj-photo/fixtures';

// Card #768: POST /api/public/hajj/package/{open,save,no-package,upload}, the calls of the personal
// Hajj package page. The token is only in the body; the answers never hold a path or a draft id.

const mocks = vi.hoisted(() => ({
  db: null as unknown,
  consumeSharedRateLimit: vi.fn(),
  uploadDocument: vi.fn(),
  organizationLocale: vi.fn(),
  pageSettings: vi.fn(),
}));

vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => mocks.db }));
vi.mock('@/lib/helpers/shared-rate-limit', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  consumeSharedRateLimit: mocks.consumeSharedRateLimit,
}));
vi.mock('@/lib/repositories/secure-document-repository', () => ({
  uploadDocument: mocks.uploadDocument,
}));
vi.mock('@/lib/repositories/locale/organization-locale-repository', () => ({
  findOrganizationLocaleBySlug: mocks.organizationLocale,
  findOrganizationLocaleByBooking: vi.fn(),
  findOrganizationLocaleByPayment: vi.fn(),
}));
vi.mock('@/lib/services/booking/fetch-org-page-settings', () => ({
  fetchOrgPageSettings: mocks.pageSettings,
}));

const routes = {
  open: (await import('@/app/api/public/hajj/package/open/route')).POST,
  report: (await import('@/app/api/public/hajj/package/report/route')).POST,
  save: (await import('@/app/api/public/hajj/package/save/route')).POST,
  'no-package': (await import('@/app/api/public/hajj/package/no-package/route')).POST,
  upload: (await import('@/app/api/public/hajj/package/upload/route')).POST,
};

type Name = keyof typeof routes;

let db: ReturnType<typeof fakePackageDb>;
let logged: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.resetAllMocks();
  db = fakePackageDb();
  mocks.db = db.client;
  mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  mocks.uploadDocument.mockResolvedValue({ path: 'ignored' });
  mocks.organizationLocale.mockResolvedValue({ organizationId: 'org', defaultLocale: 'nl' });
  mocks.pageSettings.mockResolvedValue({ checkoutTemplate: 'basic' });
  logged = vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  logged.mockRestore();
});

function request(name: Name, body: BodyInit, headers: Record<string, string> = {}) {
  return new NextRequest(`https://app.test/api/public/hajj/package/${name}`, {
    method: 'POST',
    headers: {
      'x-forwarded-for': '203.0.113.7',
      'x-hajj-organization': 'acme',
      'accept-language': 'nl-NL',
      ...headers,
    },
    body,
  });
}

function upload(kind = 'nusuk_confirmation', bytes = fakePdf()) {
  const form = new FormData();
  form.set('token', PACKAGE_TOKEN);
  form.set('person_key', 'main');
  form.set('kind', kind);
  form.set('file', new File([new Uint8Array(bytes)], 'bevestiging.pdf'));
  return form;
}

const BODIES: Record<Name, () => BodyInit> = {
  open: () => JSON.stringify({ token: PACKAGE_TOKEN }),
  report: () =>
    JSON.stringify({ token: PACKAGE_TOKEN, package_id: PACKAGE_ID, person_count: 3 }),
  save: () => JSON.stringify({ token: PACKAGE_TOKEN, package_id: PACKAGE_ID, companions: [] }),
  'no-package': () => JSON.stringify({ token: PACKAGE_TOKEN }),
  upload: () => upload(),
};

async function call(name: Name, body: BodyInit = BODIES[name](), headers = {}) {
  const response = await routes[name](request(name, body, headers));
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

const NAMES: Name[] = ['open', 'report', 'save', 'no-package', 'upload'];

describe.each([
  ['open', 60],
  ['report', 20],
  ['save', 20],
  ['upload', 60],
  ['no-package', 20],
] as const)('the rate limit of %s', (name, limit) => {
  it(`allows ${limit} per 15 minutes per address`, async () => {
    await call(name);
    expect(mocks.consumeSharedRateLimit).toHaveBeenCalledWith({
      bucket: `hajj-package-${name}`,
      clientIp: '203.0.113.7',
      limit,
      windowSeconds: 900,
    });
  });

  it('answers 429 without reading the registration', async () => {
    mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 30 });
    const answer = await call(name);
    expect(answer.status).toBe(429);
    expect(db.rpc).not.toHaveBeenCalled();
  });
});

describe.each(NAMES)('%s', (name) => {
  it('answers 200', async () => {
    const answer = await call(name);
    expect(answer.status).toBe(200);
    expect(JSON.stringify(answer.body)).not.toContain(PACKAGE_DRAFT_ID);
  });

  it('answers 404 NOT_FOUND for a token that does not work', async () => {
    db.refuse('rpc_get_hajj_registration_by_token', 'TOKEN_INVALID');
    const answer = await call(name);
    expect(answer).toMatchObject({ status: 404, body: { code: 'NOT_FOUND' } });
    expect(answer.body.error).toContain('Deze link werkt niet');
  });

  it('answers 500 without the token or the cause when the database fails', async () => {
    db.refuse('rpc_get_hajj_registration_by_token', `boom ${PACKAGE_TOKEN}`, 'XX000');
    const answer = await call(name);
    expect(answer).toMatchObject({ status: 500, body: { code: 'INTERNAL' } });
    expect(JSON.stringify(answer.body)).not.toContain('boom');
    expect(JSON.stringify(logged.mock.calls.map(String))).not.toContain(PACKAGE_TOKEN);
  });
});

describe.each(['save', 'no-package', 'upload'] as const)('%s after the conversion', (name) => {
  it('answers 409 REGISTRATION_CONVERTED', async () => {
    db.answer('rpc_get_hajj_registration_by_token', { data: convertedRegistration() });
    const answer = await call(name);
    expect(answer).toMatchObject({ status: 409, body: { code: 'REGISTRATION_CONVERTED' } });
  });
});

describe('report', () => {
  it('hands step 1 to the database', async () => {
    const answer = await call('report');
    expect(answer).toMatchObject({ status: 200, body: { state: 'open' } });
    expect(db.callsOf('rpc_report_hajj_package')).toEqual([
      { p_token: PACKAGE_TOKEN, p_package_id: PACKAGE_ID, p_person_count: 3 },
    ]);
  });

  it('asks for the package and the number of persons', async () => {
    const answer = await call('report', JSON.stringify({ token: PACKAGE_TOKEN }));
    expect(answer).toMatchObject({
      status: 422,
      body: {
        fields: {
          package_id: 'Kies het pakket dat je hebt gekocht.',
          person_count: 'Vul in met hoeveel personen je reist, jezelf meegerekend.',
        },
      },
    });
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it('answers 409 when another package was reported before', async () => {
    db.refuse('rpc_report_hajj_package', 'PACKAGE_ALREADY_REPORTED');
    expect(await call('report')).toMatchObject({
      status: 409,
      body: { code: 'PACKAGE_ALREADY_REPORTED', error: expect.any(String) },
    });
  });

  it('answers 422 with the field for a number above the season maximum', async () => {
    db.refuse('rpc_report_hajj_package', 'INVALID_PERSON_COUNT');
    expect(await call('report')).toMatchObject({
      status: 422,
      body: { fields: { person_count: expect.any(String) } },
    });
  });
});

describe('save', () => {
  it('answers 409 while step 1 is open', async () => {
    db.refuse('rpc_submit_hajj_details', 'PACKAGE_NOT_REPORTED');
    const body = JSON.stringify({ token: PACKAGE_TOKEN, companions: [] });
    expect(await call('save', body)).toMatchObject({
      status: 409,
      body: { code: 'PACKAGE_NOT_REPORTED' },
    });
  });

  it('names every wrong field in the language of the visitor', async () => {
    const body = JSON.stringify({ token: PACKAGE_TOKEN, companions: [{ person_type: 'adult' }] });
    const answer = await call('save', body);
    expect(answer).toMatchObject({
      status: 422,
      body: {
        code: 'INVALID',
        fields: {
          'companions.0.first_name': 'Vul de voornaam in zoals in het paspoort.',
        },
      },
    });
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it('refuses an unknown key and a body that is no JSON', async () => {
    const unknown = JSON.stringify({ token: PACKAGE_TOKEN, draft_id: 'x', companions: [] });
    expect((await call('save', unknown)).status).toBe(422);
    expect((await call('save', 'not json')).status).toBe(422);
  });

  it('answers 409 DUPLICATE with the field', async () => {
    db.refuse('rpc_submit_hajj_package', 'DUPLICATE_PASSPORT');
    const answer = await call('save');
    expect(answer).toMatchObject({
      status: 409,
      body: { code: 'DUPLICATE', fields: { passport_number: expect.any(String) } },
    });
  });

  it('answers 422 for a room type the package does not offer', async () => {
    db.refuse('rpc_submit_hajj_package', 'INVALID_ROOM_TYPE');
    expect(await call('save')).toMatchObject({
      status: 422,
      body: { code: 'INVALID', fields: { room_type: expect.stringContaining('kamertype') } },
    });
  });
});

describe('upload', () => {
  it('answers the reference without the folder', async () => {
    const answer = await call('upload');
    expect(answer.body.path).toMatch(/^main\/nusuk_confirmation_\d+\.pdf$/);
  });

  it('answers 422 for a wrong kind, missing fields or an unreadable body', async () => {
    expect((await call('upload', upload('visa'))).status).toBe(422);
    expect((await call('upload', new FormData())).status).toBe(422);
    expect((await call('upload', 'x', { 'content-type': 'text/plain' })).status).toBe(422);
    expect(mocks.uploadDocument).not.toHaveBeenCalled();
  });

  it('shows why Nusuk would refuse a photo', async () => {
    const answer = await call('upload', upload('passport', fakePdf()));
    expect(answer).toMatchObject({ status: 422, body: { code: 'INVALID' } });
    expect(answer.body.error).toContain('pdf werkt niet');
  });

  it('answers 500 when the storage fails', async () => {
    mocks.uploadDocument.mockRejectedValue(new Error('storage down'));
    expect(await call('upload')).toMatchObject({ status: 500, body: { code: 'INTERNAL' } });
  });
});

describe('the language of an answer', () => {
  const english = { 'accept-language': 'en-GB' };

  it('follows the visitor on the generic page', async () => {
    db.refuse('rpc_get_hajj_registration_by_token', 'TOKEN_INVALID');
    const answer = await call('open', BODIES.open(), english);
    expect(answer.body.error).toContain('This link does not work');
    expect(mocks.organizationLocale).toHaveBeenCalledWith('acme');
  });

  it('stays Dutch for an organization with its own skin', async () => {
    mocks.pageSettings.mockResolvedValue({ checkoutTemplate: 'celebrity-holidays-hajj' });
    db.refuse('rpc_get_hajj_registration_by_token', 'TOKEN_INVALID');
    const answer = await call('open', BODIES.open(), english);
    expect(answer.body.error).toContain('Deze link werkt niet');
  });

  it('asks no organization when the header is no slug', async () => {
    db.answer('rpc_get_hajj_registration_by_token', { data: openRegistration() });
    db.refuse('rpc_report_hajj_no_package', 'TOKEN_INVALID');
    await call('no-package', BODIES['no-package'](), { 'x-hajj-organization': '../x y' });
    expect(mocks.organizationLocale).not.toHaveBeenCalledWith('../x y');
  });
});
