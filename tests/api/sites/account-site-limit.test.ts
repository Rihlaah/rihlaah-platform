// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeDb, type FakeDb, fakeSupabaseClient } from './fake-site-db';
import {
  KEY_ID,
  segment,
  sha256Hex,
  SITE_KEY,
  siteRequest,
  siteTables,
  UNKNOWN_SITE_KEY,
} from './site-fixtures';

import type { SharedRateLimitInput } from '@/lib/helpers/shared-rate-limit';

// Card #819 (W-M1): the site names the visitor's address, so a leaked key can name a new one for
// every call. The site as a whole has limits too, and staff hear about it when one is reached.

const mocks = vi.hoisted(() => ({
  db: null as FakeDb | null,
  hits: new Map<string, number>(),
  sendAlert: vi.fn(),
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: mocks.sendAlert }));
// Counts like the Postgres function: a refused call is not a hit.
vi.mock('@/lib/helpers/shared-rate-limit', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  consumeSharedRateLimit: async ({ bucket, clientIp, limit }: SharedRateLimitInput) => {
    const key = `${bucket}|${clientIp}`;
    const hits = mocks.hits.get(key) ?? 0;
    if (hits >= limit) {
      return { allowed: false, retryAfterSeconds: 42 };
    }
    mocks.hits.set(key, hits + 1);
    return { allowed: true, retryAfterSeconds: 0 };
  },
}));

const { POST: forgotPassword } = await import('@/app/api/sites/v1/account/forgot-password/route');
const { POST: resendActivation } =
  await import('@/app/api/sites/v1/account/activation/resend/route');
const { POST: resetPassword } = await import('@/app/api/sites/v1/account/reset-password/route');
const { POST: confirmEmail } =
  await import('@/app/api/sites/v1/account/email-change/confirm/route');
const { POST: undoEmail } = await import('@/app/api/sites/v1/account/email-change/undo/route');
const { POST: validateReset } =
  await import('@/app/api/sites/v1/account/reset-password/validate/route');

const TOKEN = 'T'.repeat(43);
const MAIL_LIMIT = 100;
const MAIL_DAY_LIMIT = 1000;
const TOTAL_LIMIT = 1500;
const SITE_ID = siteTables().sites[0].id;

const MAIL_ENDPOINTS = [
  ['account-forgot', forgotPassword, { email: 'samira@example.test' }],
  ['account-activation-resend', resendActivation, { token: TOKEN }],
  ['account-reset', resetPassword, { token: TOKEN, password: 'Geheim!2027' }],
  ['account-email-confirm', confirmEmail, { token: TOKEN }],
  ['account-email-undo', undoEmail, { token: TOKEN }],
] as const;

const fetchMock = vi.fn();
let visitor = 0;

/** Every call names a visitor nobody has seen before. */
async function callAsNewVisitor(route: typeof forgotPassword, body: unknown, key = SITE_KEY) {
  visitor += 1;
  const request = siteRequest('/account/x', {
    method: 'POST',
    key,
    body,
    headers: {
      'x-rihlaah-visitor-ip': `10.${visitor >> 16}.${(visitor >> 8) & 255}.${visitor & 255}`,
    },
  });
  const response = await route(request, segment({}));
  return { status: response.status, headers: response.headers, body: await response.json() };
}

/** As if the site had made this many calls before. */
function seedHits(name: string, count: number) {
  mocks.hits.set(`sites:${SITE_ID}:${KEY_ID}:${name}|all-visitors`, count);
}

beforeEach(() => {
  mocks.hits.clear();
  mocks.sendAlert.mockReset().mockResolvedValue(undefined);
  mocks.db = createFakeDb({
    ...siteTables({ organization: { client_app_id: 'demotravel' } }),
    client_apps: [
      {
        id: 'demotravel',
        status: 'active',
        android_store_url: null,
        ios_store_url: null,
        link_scheme: null,
      },
    ],
  });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.supabase.co');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key');
  vi.stubGlobal('fetch', fetchMock);
  fetchMock
    .mockReset()
    .mockImplementation(
      async () => new Response(JSON.stringify({ success: true, status: 'valid' })),
    );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe.each(MAIL_ENDPOINTS)('the mails of %s', (name, route, body) => {
  it.each([
    ['15 minutes', `${name}-total`, MAIL_LIMIT],
    ['a day', `${name}-total-day`, MAIL_DAY_LIMIT],
  ])(
    'stop at the limit of the site in %s, whatever visitor it names',
    async (_w, bucket, limit) => {
      seedHits(bucket, limit - 1);

      const last = await callAsNewVisitor(route, body);
      const refused = await callAsNewVisitor(route, body);

      expect(last.status).toBe(200);
      expect(refused.status).toBe(429);
      expect(refused.body).toMatchObject({ code: 'RATE_LIMITED', retry_after_seconds: 42 });
      expect(refused.headers.get('Retry-After')).toBe('42');
      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );
});

describe('all account calls of a site', () => {
  it('stop at one limit together, whatever visitor it names', async () => {
    seedHits('account-total', TOTAL_LIMIT - 1);

    expect((await callAsNewVisitor(validateReset, { token: TOKEN })).status).toBe(200);
    expect((await callAsNewVisitor(validateReset, { token: TOKEN })).status).toBe(429);
  });

  it('leave the limit of the site alone when one visitor is refused', async () => {
    const call = () =>
      forgotPassword(
        siteRequest('/account/x', {
          method: 'POST',
          key: SITE_KEY,
          body: {},
          headers: { 'x-rihlaah-visitor-ip': '203.0.113.7' },
        }),
        segment({}),
      );
    for (let index = 0; index < 8; index += 1) {
      await call();
    }

    expect(mocks.hits.get(`sites:${SITE_ID}:${KEY_ID}:account-forgot-total|all-visitors`)).toBe(5);
    expect(mocks.sendAlert).not.toHaveBeenCalled();
  });
});

describe('a site at its limit', () => {
  it('is reported once, with the site and the limit and nothing of a visitor', async () => {
    seedHits('account-forgot-total', MAIL_LIMIT);

    for (let index = 0; index < 3; index += 1) {
      await callAsNewVisitor(forgotPassword, { email: 'samira@example.test' });
    }

    expect(mocks.sendAlert).toHaveBeenCalledTimes(1);
    const alert = mocks.sendAlert.mock.calls[0][0];
    expect(alert).toMatchObject({
      severity: 'P2',
      eventKey: 'api.sites.account.site-limit',
      dedupKey: `api.sites.account.site-limit:${SITE_ID}:${KEY_ID}:account-forgot-total`,
      context: {
        siteId: SITE_ID,
        keyId: KEY_ID,
        limitName: 'account-forgot-total',
        limit: MAIL_LIMIT,
      },
    });
    expect(alert.organizationId).toBeTruthy();
    expect(JSON.stringify(alert)).not.toMatch(/samira|10\.0\./);
  });
});

describe('a site that replaces its key', () => {
  const NEW_KEY_ID = '55555555-5555-4555-8555-555555555555';

  beforeEach(() => {
    const [oldKey] = siteTables().site_api_keys;
    mocks.db!.tables.site_api_keys.push({
      ...oldKey,
      id: NEW_KEY_ID,
      key_hash: sha256Hex(UNKNOWN_SITE_KEY),
    });
  });

  it.each([
    ['all calls', 'account-total', TOTAL_LIMIT],
    ['the mails in 15 minutes', 'account-forgot-total', MAIL_LIMIT],
    ['the mails in a day', 'account-forgot-total-day', MAIL_DAY_LIMIT],
  ])('starts with fresh counters for %s', async (_what, bucket, limit) => {
    seedHits(bucket, limit);
    const body = { email: 'samira@example.test' };

    expect((await callAsNewVisitor(forgotPassword, body)).status).toBe(429);
    expect((await callAsNewVisitor(forgotPassword, body, UNKNOWN_SITE_KEY)).status).toBe(200);
  });

  it('never puts the key itself in a counter or an alert', async () => {
    seedHits('account-total', TOTAL_LIMIT);

    await callAsNewVisitor(validateReset, { token: TOKEN });
    await callAsNewVisitor(validateReset, { token: TOKEN }, UNKNOWN_SITE_KEY);

    const written = JSON.stringify([[...mocks.hits.keys()], mocks.sendAlert.mock.calls]);
    expect(written).not.toContain('rsk_');
  });
});

describe('the spelling of a visitor address', () => {
  it.each([
    ['2001:DB8:0:0:0:0:0:1', '2001:db8::1'],
    ['2001:0db8::0001', '2001:db8::1'],
    ['::ffff:203.0.113.7', '203.0.113.7'],
    ['203.0.113.7', '203.0.113.7'],
  ])('%s counts, and is forwarded, as %s', async (address, canonical) => {
    await validateReset(
      siteRequest('/account/x', {
        method: 'POST',
        key: SITE_KEY,
        body: { token: TOKEN },
        headers: { 'x-rihlaah-visitor-ip': address },
      }),
      segment({}),
    );

    expect(mocks.hits.get(`sites:${SITE_ID}:account-reset-validate|${canonical}`)).toBe(1);
    expect(fetchMock.mock.calls[0][1].headers['x-rihlaah-client-ip']).toBe(canonical);
  });
});
