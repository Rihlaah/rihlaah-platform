// @vitest-environment node
import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SecureDocumentError } from '@/lib/repositories/secure-document-repository';

import { createFakeDb, type FakeDb, fakeSupabaseClient } from './fake-site-db';
import {
  ORG_ID,
  OTHER_ORG_ID,
  segment,
  SITE_ID,
  SITE_KEY,
  siteRequest,
  siteTables,
} from './site-fixtures';

// Card #838: the passport-update endpoints. The service that saves is our own page's and has its
// own tests; here it is a fake.

const mocks = vi.hoisted(() => ({
  db: null as FakeDb | null,
  consumeSharedRateLimit: vi.fn(),
  submitPassportUpdate: vi.fn(),
  sendAlert: vi.fn(),
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: mocks.sendAlert }));
vi.mock('@/lib/helpers/shared-rate-limit', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  consumeSharedRateLimit: mocks.consumeSharedRateLimit,
}));
vi.mock('@/lib/services/pilgrim/passport-update-submit-service', () => ({
  submitPassportUpdate: mocks.submitPassportUpdate,
}));

const { POST: openRoute } = await import('@/app/api/sites/v1/passport-update/open/route');
const { POST: submitRoute } = await import('@/app/api/sites/v1/passport-update/submit/route');

const TOKEN = 'f0e1d2c3b4a5968778695a4b3c2d1e0ff0e1d2c3b4a59687';
const UNKNOWN_TOKEN = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718';
const PASSPORT_NUMBER = 'NX1234567';
const FILE_NAME = 'paspoort-samira.pdf';
const PAST = '2026-01-01T00:00:00Z';
const MAX_FILE_BYTES = 10 * 1024 * 1024;

type Fields = Record<string, string | File>;

function seedLink(overrides: Record<string, unknown> = {}, organizationId = ORG_ID) {
  mocks.db = createFakeDb({
    ...siteTables({ organization: { company_name: 'Demo Travel' } }),
    passport_update_tokens: [
      {
        id: 'token-row-1',
        pilgrim_id: 'pilgrim-1',
        trip_id: 'trip-1',
        token: TOKEN,
        expires_at: '2999-01-01T00:00:00Z',
        used_at: null,
        revoked_at: null,
        pilgrims: {
          id: 'pilgrim-1',
          first_name: 'Samira',
          last_name: 'El Amrani',
          organization_id: organizationId,
        },
        ...overrides,
      },
    ],
  });
}

function open(body: unknown = { token: TOKEN }, key?: string | null) {
  const request = siteRequest('/passport-update/open', { method: 'POST', body, key });
  return openRoute(request, segment({}));
}

function pdf(content: BlobPart = '%PDF-1.7', name = FILE_NAME, type = 'application/pdf') {
  return new File([content], name, { type });
}

function submission(overrides: Fields = {}): Fields {
  return {
    token: TOKEN,
    passport_number: PASSPORT_NUMBER,
    passport_expiry_date: '2032-01-31',
    file: pdf(),
    ...overrides,
  };
}

function formOf(fields: Fields): FormData {
  const form = new FormData();
  Object.entries(fields).forEach(([name, value]) => form.append(name, value));
  return form;
}

function submitForm(form: FormData, key: string | null = SITE_KEY) {
  const request = new NextRequest('https://app.rihlaah.test/api/sites/v1/passport-update/submit', {
    method: 'POST',
    headers: {
      'x-forwarded-for': '198.51.100.7',
      ...(key ? { authorization: `Bearer ${key}` } : {}),
    },
    body: form,
  });
  return submitRoute(request, segment({}));
}

const submit = (overrides: Fields = {}) => submitForm(formOf(submission(overrides)));

const endpoints = {
  open: {
    call: (token: string) => open({ token }),
    withoutKey: () => open({ token: TOKEN }, null),
  },
  submit: {
    call: (token: string) => submit({ token }),
    withoutKey: () => submitForm(formOf(submission()), null),
  },
};
const names = Object.keys(endpoints) as (keyof typeof endpoints)[];

async function codeOf(response: Response) {
  return [response.status, (await response.json()).code];
}

async function problemPaths(response: Response): Promise<string[]> {
  expect(response.status).toBe(400);
  const { code, details } = await response.json();
  expect(code).toBe('VALIDATION_FAILED');
  return details.map(({ path }: { path: string }) => path);
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  mocks.submitPassportUpdate.mockResolvedValue({ ok: true, tripsChecked: 1, alertsResolved: 1 });
  seedLink();
});

describe.each(names)('the link, for %s', (name) => {
  const { call, withoutKey } = endpoints[name];

  async function wholeAnswer(token: string) {
    const response = await call(token);
    const headers = [...response.headers.entries()];
    return { status: response.status, headers, body: await response.text() };
  }

  it('answers a link of another company byte for byte like an unknown link', async () => {
    const unknown = await wholeAnswer(UNKNOWN_TOKEN);
    expect(unknown).toMatchObject({ status: 404, body: expect.stringContaining('"NOT_FOUND"') });

    for (const state of [{}, { used_at: PAST }, { revoked_at: PAST }, { expires_at: PAST }]) {
      seedLink(state, OTHER_ORG_ID);
      expect(await wholeAnswer(TOKEN)).toEqual(unknown);
    }
    expect(mocks.submitPassportUpdate).not.toHaveBeenCalled();
  });

  it('reads the database just as often for both', async () => {
    seedLink({}, OTHER_ORG_ID);
    await call(TOKEN);
    const readsForForeign = mocks.db!.selects.map(({ table }) => table);
    seedLink({}, OTHER_ORG_ID);
    await call(UNKNOWN_TOKEN);
    expect(mocks.db!.selects.map(({ table }) => table)).toEqual(readsForForeign);
  });

  it('answers a malformed link like an unknown one, without asking the database', async () => {
    const unknown = await wholeAnswer(UNKNOWN_TOKEN);
    mocks.db!.failing.add('passport_update_tokens');
    expect(await wholeAnswer("x' or 1=1")).toEqual(unknown);
  });

  it.each([
    [{ revoked_at: PAST, used_at: PAST, expires_at: PAST }, 'LINK_REPLACED'],
    [{ used_at: PAST, expires_at: PAST }, 'LINK_USED'],
    [{ expires_at: PAST }, 'LINK_EXPIRED'],
  ])('tells a dead link apart (%o)', async (state, code) => {
    seedLink(state);
    expect(await codeOf(await call(TOKEN))).toEqual([410, code]);
    expect(mocks.submitPassportUpdate).not.toHaveBeenCalled();
  });

  it('is limited per site and visitor, before the body is read', async () => {
    mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 60 });
    expect(await codeOf(await call(''))).toEqual([429, 'RATE_LIMITED']);
    expect(mocks.consumeSharedRateLimit).toHaveBeenCalledWith(
      expect.objectContaining({
        bucket: `sites:${SITE_ID}:passport-${name}`,
        limit: name === 'open' ? 60 : 20,
      }),
    );
  });

  it('needs the site key', async () => {
    expect(await codeOf(await withoutKey())).toEqual([401, 'SITE_KEY_INVALID']);
  });

  it('refuses an empty and a too long token', async () => {
    expect(await problemPaths(await call(' '))).toEqual(['token']);
    expect(await problemPaths(await call('a'.repeat(201)))).toEqual(['token']);
  });

  it('alerts when the link cannot be read, without the token', async () => {
    mocks.db!.failing.add('passport_update_tokens');
    expect(await codeOf(await call(TOKEN))).toEqual([500, 'INTERNAL']);
    expect(mocks.sendAlert).toHaveBeenCalledTimes(1);
    expect(loggedText()).not.toContain(TOKEN);
  });
});

function loggedText(): string {
  return JSON.stringify([mocks.sendAlert.mock.calls, vi.mocked(console.error).mock.calls]);
}

describe('POST /passport-update/open', () => {
  it('answers the first name and the company, and nothing else', async () => {
    const response = await open();
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({
      status: 'valid',
      first_name: 'Samira',
      company_name: 'Demo Travel',
    });
    expect(mocks.db!.updates.filter(({ table }) => table !== 'site_api_keys')).toEqual([]);
  });

  it('answers null for a name that is not known', async () => {
    seedLink({ pilgrims: { id: 'pilgrim-1', first_name: ' ', organization_id: ORG_ID } });
    mocks.db!.tables.organizations[0].company_name = null;
    expect(await (await open()).json()).toEqual({
      status: 'valid',
      first_name: null,
      company_name: null,
    });
  });

  it('refuses an unknown field', async () => {
    expect(await problemPaths(await open({ token: TOKEN, organization_id: ORG_ID }))).toEqual(['']);
  });
});

describe('POST /passport-update/submit', () => {
  it('saves through the service of our own page', async () => {
    const response = await submit({ passport_number: ` ${PASSPORT_NUMBER} ` });
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ status: 'updated' });

    const [input] = mocks.submitPassportUpdate.mock.calls[0];
    expect(input).toMatchObject({
      token: TOKEN,
      passportNumber: PASSPORT_NUMBER,
      passportExpiryDate: '2032-01-31',
    });
    expect(input.file.name).toBe(FILE_NAME);
  });

  it.each([
    ['an empty number', { passport_number: '  ' }, 'passport_number'],
    ['a too long number', { passport_number: 'N'.repeat(51) }, 'passport_number'],
    ['a date that does not exist', { passport_expiry_date: '2032-02-31' }, 'passport_expiry_date'],
    ['a date in another form', { passport_expiry_date: '31-01-2032' }, 'passport_expiry_date'],
    ['a text for the file', { file: 'text' }, 'file'],
    ['an empty file', { file: pdf('') }, 'file'],
    ['a file above 10 MB', { file: pdf(new Uint8Array(MAX_FILE_BYTES + 1)) }, 'file'],
    ['another type', { file: pdf('<svg/>', 'p.svg', 'image/svg+xml') }, 'file'],
    ['an unknown field', { pilgrim_id: 'pilgrim-2' }, ''],
  ])('refuses %s', async (_case, overrides, path) => {
    expect(await problemPaths(await submit(overrides as unknown as Fields))).toEqual([path]);
    expect(mocks.submitPassportUpdate).not.toHaveBeenCalled();
  });

  it.each(['passport_number', 'passport_expiry_date', 'file'])(
    'refuses a body without %s',
    async (field) => {
      const form = formOf(submission());
      form.delete(field);
      expect(await problemPaths(await submitForm(form))).toEqual([field]);
    },
  );

  it('refuses a second file and a body that is no form', async () => {
    const form = formOf(submission());
    form.append('file', pdf());
    expect(await problemPaths(await submitForm(form))).toEqual(['file']);

    const json = siteRequest('/passport-update/submit', { method: 'POST', body: {} });
    expect(await problemPaths(await submitRoute(json, segment({})))).toEqual(['']);
    expect(mocks.submitPassportUpdate).not.toHaveBeenCalled();
  });

  it.each(['image/jpeg', 'image/png', 'image/webp'])('accepts %s', async (type) => {
    expect((await submit({ file: pdf('x', 'copy', type) })).status).toBe(200);
  });

  it.each([true, false])('answers a passport that is still too short (%s)', async (sent) => {
    mocks.submitPassportUpdate.mockResolvedValue({
      ok: false,
      code: 'PASSPORT_STILL_INSUFFICIENT',
      failingTrips: [
        {
          trip_id: 'trip-1',
          trip_name: 'Umrah december',
          end_date: '2027-01-05',
          required_until: '2027-06-22',
        },
      ],
      newLinkSent: sent,
    });
    const response = await submit();
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({
      code: 'PASSPORT_STILL_INSUFFICIENT',
      error: expect.any(String),
      trips: [{ name: 'Umrah december', required_until: '2027-06-22' }],
      new_link_sent: sent,
    });
  });

  it.each([
    ['TOKEN_NOT_FOUND', 404, 'NOT_FOUND'],
    ['TOKEN_REVOKED', 410, 'LINK_REPLACED'],
    ['TOKEN_ALREADY_USED', 410, 'LINK_USED'],
    ['TOKEN_EXPIRED', 410, 'LINK_EXPIRED'],
    ['PASSPORT_NUMBER_REQUIRED', 400, 'VALIDATION_FAILED'],
    ['PASSPORT_EXPIRY_REQUIRED', 400, 'VALIDATION_FAILED'],
    ['UNKNOWN', 500, 'INTERNAL'],
  ])('maps %s of the service', async (serviceCode, status, code) => {
    mocks.submitPassportUpdate.mockResolvedValue({ ok: false, code: serviceCode });
    expect(await codeOf(await submit())).toEqual([status, code]);
    expect(mocks.sendAlert).toHaveBeenCalledTimes(status === 500 ? 1 : 0);
  });

  it('answers a file whose content is not its type as a wrong file', async () => {
    mocks.submitPassportUpdate.mockRejectedValue(
      new SecureDocumentError('File content does not match its type', 'validation', 400),
    );
    expect(await problemPaths(await submit())).toEqual(['file']);
    expect(mocks.sendAlert).not.toHaveBeenCalled();
  });

  it('logs nothing of the form when saving fails', async () => {
    mocks.submitPassportUpdate.mockRejectedValue(
      new Error(`${TOKEN} ${PASSPORT_NUMBER} ${FILE_NAME}`),
    );
    expect(await codeOf(await submit())).toEqual([500, 'INTERNAL']);
    for (const secret of [TOKEN, PASSPORT_NUMBER, FILE_NAME]) {
      expect(loggedText()).not.toContain(secret);
    }
  });
});
