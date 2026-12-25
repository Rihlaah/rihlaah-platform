// @vitest-environment node
import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  convertedRegistration,
  fakePackageDb,
  MAIN_PERSON_ID,
  openRegistration,
  PACKAGE_DRAFT_ID,
  PACKAGE_ID,
  PACKAGE_ORGANIZATION_ROW,
  PACKAGE_SEASON_ROW,
  PACKAGE_TOKEN,
} from '../../stubs/hajj-package';
import { fakePdf } from '../../unit/lib/hajj-photo/fixtures';
import { createFakeDb, fakeSupabaseClient } from './fake-site-db';
import {
  ORG_ID,
  OTHER_ORG_ID,
  segment,
  SITE_ID,
  SITE_KEY,
  siteRequest,
  siteTables,
} from './site-fixtures';

// Card #768: POST /api/sites/v1/hajj/package/{open,report,save,no-package,upload}, the same personal page for a
// client website. Only registrations of the key's own organization; the token is in the body.

const mocks = vi.hoisted(() => ({
  client: null as unknown,
  consumeSharedRateLimit: vi.fn(),
  uploadDocument: vi.fn(),
  sendAlert: vi.fn(),
}));

vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => mocks.client }));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: mocks.sendAlert }));
vi.mock('@/lib/helpers/shared-rate-limit', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  consumeSharedRateLimit: mocks.consumeSharedRateLimit,
}));
vi.mock('@/lib/repositories/secure-document-repository', () => ({
  uploadDocument: mocks.uploadDocument,
}));

const routes = {
  open: (await import('@/app/api/sites/v1/hajj/package/open/route')).POST,
  report: (await import('@/app/api/sites/v1/hajj/package/report/route')).POST,
  save: (await import('@/app/api/sites/v1/hajj/package/save/route')).POST,
  'no-package': (await import('@/app/api/sites/v1/hajj/package/no-package/route')).POST,
  upload: (await import('@/app/api/sites/v1/hajj/package/upload/route')).POST,
};

type Name = keyof typeof routes;
const NAMES = Object.keys(routes) as Name[];
const WRITES = ['report', 'save', 'no-package', 'upload'] as const;

let db: ReturnType<typeof fakePackageDb>;
let logged: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.resetAllMocks();
  db = fakePackageDb();
  const tables = createFakeDb({
    ...siteTables({ organization: { ...PACKAGE_ORGANIZATION_ROW, default_locale: 'nl' } }),
    hajj_seasons: [PACKAGE_SEASON_ROW],
  });
  mocks.client = { ...fakeSupabaseClient(tables), rpc: db.rpc };
  mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  mocks.uploadDocument.mockResolvedValue({ path: 'ignored' });
  logged = vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  logged.mockRestore();
});

function upload(kind = 'nusuk_confirmation') {
  const form = new FormData();
  form.set('token', PACKAGE_TOKEN);
  form.set('person_key', MAIN_PERSON_ID);
  form.set('kind', kind);
  form.set('file', new File([new Uint8Array(fakePdf())], 'bevestiging.pdf'));
  return form;
}

const SAVE_BODY = { token: PACKAGE_TOKEN, package_id: PACKAGE_ID, companions: [] };
const REPORT_BODY = { token: PACKAGE_TOKEN, package_id: PACKAGE_ID, person_count: 3 };
const JSON_BODIES: Partial<Record<Name, object>> = { save: SAVE_BODY, report: REPORT_BODY };

function requestOf(name: Name, body?: unknown) {
  if (name !== 'upload') {
    const json = body ?? JSON_BODIES[name] ?? { token: PACKAGE_TOKEN };
    return siteRequest(`/hajj/package/${name}`, { method: 'POST', body: json });
  }
  return new NextRequest('https://app.rihlaah.test/api/sites/v1/hajj/package/upload', {
    method: 'POST',
    headers: { authorization: `Bearer ${SITE_KEY}`, 'x-rihlaah-visitor-ip': '203.0.113.7' },
    body: (body ?? upload()) as FormData,
  });
}

async function call(name: Name, body?: unknown) {
  const response = await routes[name](requestOf(name, body), segment({}));
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

describe.each([
  ['open', 60],
  ['report', 20],
  ['save', 20],
  ['upload', 60],
  ['no-package', 20],
] as const)('the rate limit of %s', (name, limit) => {
  it(`allows ${limit} per 15 minutes per visitor of the site`, async () => {
    await call(name);
    expect(mocks.consumeSharedRateLimit).toHaveBeenCalledWith(
      expect.objectContaining({
        bucket: `sites:${SITE_ID}:hajj-package-${name}`,
        limit,
        windowSeconds: 900,
      }),
    );
  });

  it('answers 429 without reading the registration', async () => {
    mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 30 });
    expect((await call(name)).status).toBe(429);
    expect(db.rpc).not.toHaveBeenCalled();
  });
});

describe('open', () => {
  it('returns the registration with its season, organization and packages', async () => {
    const answer = await call('open');
    expect(answer.status).toBe(200);
    expect(answer.body).toEqual({
      state: 'open',
      season: {
        slug: 'hadj-2027',
        label: 'Hadj 2027',
        expected_start_date: '2027-05-10',
        max_persons: 4,
      },
      organization: { name: 'Acme Reizen', email: 'info@acme.test', phone: '020 1234567' },
      registration: expect.objectContaining({ registration_number: 'HAJJ-2027-00984' }),
      persons: [expect.objectContaining({ id: MAIN_PERSON_ID, passport_valid: null })],
      packages: [expect.objectContaining({ room_types: ['2-persoons', '4-persoons'] })],
      missing: [{ code: 'PACKAGE_MISSING' }],
    });
    expect(JSON.stringify(answer.body)).not.toContain(PACKAGE_DRAFT_ID);
    expect(answer.body.registration).not.toHaveProperty('id');
    expect(answer.body.registration).not.toHaveProperty('draft_id');
  });

  it('shows the trip of a converted registration', async () => {
    db.answer('rpc_get_hajj_registration_by_token', { data: convertedRegistration() });
    const answer = await call('open');
    expect(answer.body).toMatchObject({ state: 'converted', trip: { name: 'Hadj 2027' } });
  });
});

describe.each(NAMES)('%s', (name) => {
  it('answers 401 without a site key', async () => {
    const request = siteRequest(`/hajj/package/${name}`, { method: 'POST', key: null, body: {} });
    const response = await routes[name](request, segment({}));
    expect(response.status).toBe(401);
  });

  it('answers 404 for a token that does not work', async () => {
    db.refuse('rpc_get_hajj_registration_by_token', 'TOKEN_INVALID');
    expect(await call(name)).toEqual({
      status: 404,
      body: { code: 'NOT_FOUND', error: 'Not found.' },
    });
  });

  it('answers 404 for a registration of another organization, and changes nothing', async () => {
    db.answer('rpc_get_hajj_registration_by_token', {
      data: { ...openRegistration(), organization_id: OTHER_ORG_ID },
    });
    expect(await call(name)).toMatchObject({ status: 404, body: { code: 'NOT_FOUND' } });
    expect(db.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.uploadDocument).not.toHaveBeenCalled();
    expect(ORG_ID).not.toBe(OTHER_ORG_ID);
  });

  it('answers 500 and alerts when the database fails, without the token', async () => {
    db.refuse('rpc_get_hajj_registration_by_token', `boom ${PACKAGE_TOKEN}`, 'XX000');
    const answer = await call(name);
    expect(answer).toMatchObject({ status: 500, body: { code: 'INTERNAL' } });
    expect(mocks.sendAlert).toHaveBeenCalledWith(
      expect.objectContaining({ eventKey: `api.sites.hajj-package.${name}.unhandled` }),
    );
    const trace = JSON.stringify([logged.mock.calls.map(String), mocks.sendAlert.mock.calls]);
    expect(trace).not.toContain(PACKAGE_TOKEN);
  });
});

describe.each(WRITES)('%s after the conversion', (name) => {
  it('answers 409 REGISTRATION_CONVERTED', async () => {
    db.answer('rpc_get_hajj_registration_by_token', { data: convertedRegistration() });
    expect(await call(name)).toMatchObject({
      status: 409,
      body: { code: 'REGISTRATION_CONVERTED', error: expect.any(String) },
    });
  });
});

describe('refusals of save', () => {
  it('answers 400 with every wrong field', async () => {
    const answer = await call('save', { token: PACKAGE_TOKEN, companions: [], draft_id: 'x' });
    expect(answer).toMatchObject({ status: 400, body: { code: 'VALIDATION_FAILED' } });
    const paths = (answer.body.details as { path: string }[]).map((detail) => detail.path);
    expect(paths).toEqual(['']);
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it('answers 400 for a check of the database, with the field', async () => {
    db.refuse('rpc_submit_hajj_package', 'INVALID_ROOM_TYPE');
    expect(await call('save')).toMatchObject({
      status: 400,
      body: { code: 'VALIDATION_FAILED', details: [{ path: 'room_type' }] },
    });
  });

  it('answers 409 DUPLICATE with the field', async () => {
    db.refuse('rpc_submit_hajj_package', 'DUPLICATE_NUSUK_EMAIL');
    expect(await call('save')).toMatchObject({
      status: 409,
      body: { code: 'DUPLICATE', details: [{ path: 'nusuk_account_email' }] },
    });
  });
});

describe('upload', () => {
  it('answers the reference without the folder', async () => {
    const answer = await call('upload');
    expect(answer.status).toBe(200);
    expect(Object.keys(answer.body)).toEqual(['path']);
    expect(answer.body.path).toMatch(new RegExp(`^${MAIN_PERSON_ID}/nusuk_confirmation_`));
  });

  it('answers 400 for a wrong kind of file', async () => {
    expect(await call('upload', upload('passport'))).toMatchObject({
      status: 400,
      body: { code: 'VALIDATION_FAILED', details: [{ path: 'file' }] },
    });
    expect(mocks.uploadDocument).not.toHaveBeenCalled();
  });

  it('answers 500 when the storage fails', async () => {
    mocks.uploadDocument.mockRejectedValue(new Error('storage down'));
    expect(await call('upload')).toMatchObject({ status: 500, body: { code: 'INTERNAL' } });
    expect(mocks.sendAlert).toHaveBeenCalled();
  });
});
