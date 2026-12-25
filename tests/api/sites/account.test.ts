// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeDb, type FakeDb, fakeSupabaseClient } from './fake-site-db';
import { segment, SITE_KEY, siteRequest, siteTables } from './site-fixtures';

import type { NextRequest } from 'next/server';

// Card #819: the account pages of a company's own app, on its client website. The edge functions
// are fakes (a stubbed fetch); what is tested is what the site API sends them and what it says back.

const mocks = vi.hoisted(() => ({ db: null as FakeDb | null, consumeSharedRateLimit: vi.fn() }));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));
vi.mock('@/lib/helpers/shared-rate-limit', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  consumeSharedRateLimit: mocks.consumeSharedRateLimit,
}));

const routes = {
  'forgot-password': (await import('@/app/api/sites/v1/account/forgot-password/route')).POST,
  'reset-password/validate': (
    await import('@/app/api/sites/v1/account/reset-password/validate/route')
  ).POST,
  'reset-password': (await import('@/app/api/sites/v1/account/reset-password/route')).POST,
  'activation/validate': (await import('@/app/api/sites/v1/account/activation/validate/route'))
    .POST,
  activation: (await import('@/app/api/sites/v1/account/activation/route')).POST,
  'activation/resend': (await import('@/app/api/sites/v1/account/activation/resend/route')).POST,
  'email-change/validate': (await import('@/app/api/sites/v1/account/email-change/validate/route'))
    .POST,
  'email-change/confirm': (await import('@/app/api/sites/v1/account/email-change/confirm/route'))
    .POST,
  'email-change/undo': (await import('@/app/api/sites/v1/account/email-change/undo/route')).POST,
};

type Endpoint = keyof typeof routes;

const APP_ID = 'demotravel';
const VISITOR = '203.0.113.7';
const TOKEN = 'T'.repeat(43);
const PASSWORD = 'Geheim!2027';
const EMAIL = 'samira@example.test';
const ANDROID = 'https://play.google.com/store/apps/details?id=nl.demotravel.app';
const APP = {
  android_store_url: ANDROID,
  ios_store_url: null,
  link_scheme: 'nl.demotravel.app',
};

const BODIES: Record<Endpoint, Record<string, unknown>> = {
  'forgot-password': { email: EMAIL },
  'reset-password/validate': { token: TOKEN },
  'reset-password': { token: TOKEN, password: PASSWORD },
  'activation/validate': { token: TOKEN },
  activation: { token: TOKEN, password: PASSWORD },
  'activation/resend': { token: TOKEN },
  'email-change/validate': { token: TOKEN, purpose: 'confirm' },
  'email-change/confirm': { token: TOKEN },
  'email-change/undo': { token: TOKEN },
};

const ENDPOINTS = Object.keys(BODIES) as Endpoint[];

const fetchMock = vi.fn();

function appRow(overrides: Record<string, unknown> = {}) {
  return { id: APP_ID, status: 'active', ...APP, ...overrides };
}

function seed(options: { appId?: string | null; app?: Record<string, unknown> } = {}) {
  const appId = options.appId === undefined ? APP_ID : options.appId;
  mocks.db = createFakeDb({
    ...siteTables({ organization: { client_app_id: appId } }),
    client_apps: [appRow(options.app)],
  });
}

function functionAnswers(status: number, body: Record<string, unknown>) {
  fetchMock.mockImplementation(async () => new Response(JSON.stringify(body), { status }));
}

interface CallOptions {
  body?: unknown;
  visitor?: string | null;
  key?: string;
}

async function call(endpoint: Endpoint, options: CallOptions = {}) {
  const visitor = options.visitor === undefined ? VISITOR : options.visitor;
  const request: NextRequest = siteRequest(`/account/${endpoint}`, {
    method: 'POST',
    key: options.key ?? SITE_KEY,
    body: options.body ?? BODIES[endpoint],
    headers: visitor === null ? {} : { 'x-rihlaah-visitor-ip': visitor },
  });
  const response = await routes[endpoint](request, segment({}));
  const text = await response.text();
  return { status: response.status, body: JSON.parse(text), text, response };
}

function sent(index = 0) {
  const [url, init] = fetchMock.mock.calls[index] as [string, RequestInit];
  return {
    url,
    headers: init.headers as Record<string, string>,
    body: JSON.parse(init.body as string) as Record<string, unknown>,
  };
}

const log: string[] = [];

beforeEach(() => {
  vi.clearAllMocks();
  seed();
  log.length = 0;
  for (const level of ['log', 'warn', 'error', 'info'] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      log.push(JSON.stringify(args.map((arg) => (arg instanceof Error ? arg.message : arg))));
    });
  }
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.supabase.co');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key');
  vi.stubGlobal('fetch', fetchMock);
  mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  functionAnswers(200, { success: true, status: 'valid' });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe.each(ENDPOINTS)('POST /account/%s: the gate', (endpoint) => {
  it('refuses a call without a site key', async () => {
    const answer = await call(endpoint, { key: 'rsk_nope' });

    expect(answer.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([null, '', 'unknown', '203.0.113.7, 10.0.0.1', 'fe80::1%eth0'])(
    'refuses the visitor address %j rather than sharing a limit',
    async (visitor) => {
      const answer = await call(endpoint, { visitor });

      expect(answer.status).toBe(400);
      expect(answer.body.code).toBe('VISITOR_IP_REQUIRED');
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['has no app', { appId: null }],
    ['uses the Rihlaah app', { appId: 'rihlaah', app: { id: 'rihlaah' } }],
    ['has a disabled app', { app: { status: 'disabled' } }],
    ['has a draft app', { app: { status: 'draft' } }],
  ])('is unavailable for a company that %s', async (_label, options) => {
    seed(options);

    const answer = await call(endpoint);

    expect(answer.status).toBe(403);
    expect(answer.body.code).toBe('ACCOUNT_PAGES_UNAVAILABLE');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  // An older edge function would ignore the app and the visitor and act for Rihlaah logins.
  it('is unavailable while the backend has no account pages yet', async () => {
    mocks.db!.rpcErrors.organization_app_disabled = { code: 'PGRST202', message: 'not found' };

    const answer = await call(endpoint);

    expect(answer.status).toBe(403);
    expect(answer.body.code).toBe('ACCOUNT_PAGES_UNAVAILABLE');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('forwards nothing when the backend cannot be asked', async () => {
    mocks.db!.rpcErrors.organization_app_disabled = { code: 'XX000', message: 'down' };

    const answer = await call(endpoint);

    expect(answer.status).toBeGreaterThanOrEqual(500);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('limits per site and visitor before anything is forwarded', async () => {
    mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 42 });

    const answer = await call(endpoint);

    expect(answer.status).toBe(429);
    expect(answer.body).toMatchObject({ code: 'RATE_LIMITED', retry_after_seconds: 42 });
    expect(mocks.consumeSharedRateLimit).toHaveBeenCalledWith(
      expect.objectContaining({ clientIp: VISITOR }),
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses an unknown field', async () => {
    const answer = await call(endpoint, { body: { ...BODIES[endpoint], app_id: 'other' } });

    expect(answer.status).toBe(400);
    expect(answer.body.code).toBe('VALIDATION_FAILED');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('forwards with the server key, the app of the site and the visitor address', async () => {
    await call(endpoint);

    const { url, headers } = sent();
    expect(url).toMatch(
      /^https:\/\/project\.supabase\.co\/functions\/v1\/[a-z-]+\?forceFunctionRegion=eu-central-1$/,
    );
    expect(headers).toEqual({
      apikey: 'anon-key',
      'Content-Type': 'application/json',
      'x-rihlaah-server-key': 'service-key',
      'x-app-id': APP_ID,
      'x-rihlaah-client-ip': VISITOR,
    });
    expect(url).not.toContain(TOKEN);
  });
});

describe('the functions behind the endpoints', () => {
  it.each<[Endpoint, string, Record<string, unknown>]>([
    ['forgot-password', 'forgot-password', { email: EMAIL }],
    ['reset-password/validate', 'validate-reset-token', { token: TOKEN }],
    ['reset-password', 'reset-password', { token: TOKEN, password: PASSWORD }],
    ['activation/validate', 'validate-activation-token', { token: TOKEN }],
    ['activation', 'activate-account', { token: TOKEN, password: PASSWORD }],
    ['activation/resend', 'resend-activation', { token: TOKEN }],
    [
      'email-change/validate',
      'validate-email-change-token',
      { token: TOKEN, purpose: 'email_change' },
    ],
    ['email-change/confirm', 'confirm-email-change', { token: TOKEN }],
    ['email-change/undo', 'cancel-email-change', { token: TOKEN }],
  ])('%s calls %s', async (endpoint, name, body) => {
    await call(endpoint);

    expect(sent().url).toContain(`/functions/v1/${name}?`);
    expect(sent().body).toEqual(body);
  });

  it('passes the captcha token on and keeps the locale to itself', async () => {
    await call('forgot-password', { body: { email: EMAIL, captcha_token: 'cap', locale: 'nl' } });
    await call('activation/resend', { body: { token: TOKEN, captcha_token: 'cap' } });

    expect(sent(0).body).toEqual({ email: EMAIL, captcha_token: 'cap' });
    expect(sent(1).body).toEqual({ token: TOKEN, captcha_token: 'cap' });
  });

  it('asks for the undo token of an undo', async () => {
    await call('email-change/validate', { body: { token: TOKEN, purpose: 'undo' } });

    expect(sent().body.purpose).toBe('email_change_cancel');
  });
});

describe('forgot-password always says the same', () => {
  const accepted = { status: 'accepted' };

  it.each([
    [200, { success: true }],
    [400, { success: false, error_code: 'invalid_request' }],
    [500, { success: false, error_code: 'internal_error' }],
    [503, { success: false, error_code: 'try_again' }],
    [403, { success: false, error_code: 'origin_not_allowed' }],
  ])('for a function answer %i %j', async (status, body) => {
    functionAnswers(status, body);

    const answer = await call('forgot-password');

    expect(answer.status).toBe(200);
    expect(answer.body).toEqual(accepted);
  });

  it('when the function cannot be reached', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));

    const answer = await call('forgot-password');

    expect(answer.body).toEqual(accepted);
  });

  it('never before the floor of the function', async () => {
    const startedAt = performance.now();

    await call('forgot-password');

    expect(performance.now() - startedAt).toBeGreaterThanOrEqual(1000);
  });

  it.each([
    ['captcha_required', 'CAPTCHA_REQUIRED'],
    ['captcha_failed', 'CAPTCHA_FAILED'],
  ])('except that %s is shown', async (errorCode, code) => {
    functionAnswers(400, { success: false, error_code: errorCode });

    const answer = await call('forgot-password');

    expect(answer.status).toBe(428);
    expect(answer.body.code).toBe(code);
  });

  it('logs no address', async () => {
    functionAnswers(500, { success: false, error_code: 'internal_error' });

    await call('forgot-password');

    expect(log.join()).not.toContain(EMAIL);
  });
});

describe('a link that cannot be used', () => {
  const checks: Endpoint[] = [
    'reset-password/validate',
    'activation/validate',
    'email-change/validate',
  ];
  const statuses = [
    ['invalid', 404, 'INVALID_LINK'],
    ['used', 410, 'LINK_USED'],
    ['expired', 410, 'LINK_EXPIRED'],
    ['revoked', 410, 'LINK_EXPIRED'],
  ] as const;

  it.each(checks)('%s answers its status', async (endpoint) => {
    for (const [tokenStatus, status, code] of statuses) {
      functionAnswers(200, { success: true, status: tokenStatus });

      const answer = await call(endpoint);

      expect([answer.status, answer.body.code]).toEqual([status, code]);
    }
  });

  const uses: Endpoint[] = [
    'reset-password',
    'activation',
    'email-change/confirm',
    'email-change/undo',
  ];

  it.each(uses)('%s answers the status of the refusal', async (endpoint) => {
    for (const [tokenStatus, status, code] of statuses) {
      functionAnswers(410, {
        success: false,
        error_code: 'token_not_usable',
        status: tokenStatus,
      });

      const answer = await call(endpoint);

      expect([answer.status, answer.body.code]).toEqual([status, code]);
    }
  });

  it.each(['email-change/confirm', 'email-change/undo'] as const)(
    '%s says when nothing could be changed',
    async (endpoint) => {
      functionAnswers(410, { success: false, error_code: 'token_not_usable' });

      const answer = await call(endpoint);

      expect([answer.status, answer.body.code]).toEqual([409, 'CHANGE_NOT_POSSIBLE']);
    },
  );

  it('offers the app for a used activation link', async () => {
    functionAnswers(200, {
      success: true,
      status: 'used',
      display_name: 'Samira',
      app_only: true,
    });

    const answer = await call('activation/validate');

    expect(answer.body).toMatchObject({ code: 'LINK_USED', app_only: true, app: APP });
    expect(answer.text).not.toContain('Samira');
  });
});

describe('the success answers', () => {
  it('activation/validate gives only what the page shows', async () => {
    functionAnswers(200, {
      status: 'valid',
      display_name: 'Samira',
      app_only: true,
      email: EMAIL,
      user_id: 'u-1',
    });

    const answer = await call('activation/validate');

    expect(answer.body).toEqual({
      status: 'valid',
      display_name: 'Samira',
      app_only: true,
      app: APP,
    });
  });

  it('activation drops the address the function returns', async () => {
    functionAnswers(200, { success: true, email: EMAIL });

    const answer = await call('activation');

    expect(answer.body).toEqual({ status: 'activated', app: APP });
  });

  it('reset-password drops which client the login uses', async () => {
    functionAnswers(200, { success: true, sign_in_client: 'app' });

    const answer = await call('reset-password');

    expect(answer.body).toEqual({ status: 'password_set', app: APP });
  });

  it('a resend says when the new link expires', async () => {
    functionAnswers(200, { success: true, expires_at: '2027-01-08T10:00:00Z' });

    const answer = await call('activation/resend');

    expect(answer.body).toEqual({ status: 'sent', expires_at: '2027-01-08T10:00:00Z' });
  });

  it.each([
    ['reset-password/validate', 'valid'],
    ['email-change/validate', 'valid'],
    ['email-change/confirm', 'confirmed'],
    ['email-change/undo', 'undone'],
  ] as const)('%s answers %s', async (endpoint, status) => {
    const answer = await call(endpoint);

    expect(answer.body).toEqual({ status });
    expect(answer.response.headers.get('cache-control')).toBe('no-store');
  });
});

describe('refusals of the functions', () => {
  it('names the rule a weak password breaks', async () => {
    functionAnswers(400, {
      success: false,
      error_code: 'weak_password',
      problems: ['too_short', 'leaked', 'something_new'],
    });

    const answer = await call('reset-password');

    expect(answer.status).toBe(422);
    expect(answer.body).toMatchObject({
      code: 'WEAK_PASSWORD',
      problems: ['too_short', 'leaked'],
    });
  });

  it.each<[Endpoint, number, string, number, string]>([
    ['reset-password', 400, 'same_password', 422, 'SAME_PASSWORD'],
    ['reset-password', 429, 'rate_limited', 429, 'RATE_LIMITED'],
    ['activation/validate', 429, 'rate_limited', 429, 'RATE_LIMITED'],
    ['activation/resend', 410, 'invalid_token', 404, 'INVALID_LINK'],
    ['activation/resend', 409, 'token_still_valid', 409, 'TOKEN_STILL_VALID'],
    ['activation/resend', 409, 'already_activated', 409, 'ALREADY_ACTIVATED'],
    ['activation/resend', 400, 'captcha_required', 428, 'CAPTCHA_REQUIRED'],
    ['activation/resend', 502, 'send_failed', 503, 'SERVICE_UNAVAILABLE'],
    ['activation', 500, 'internal_error', 503, 'SERVICE_UNAVAILABLE'],
    ['email-change/confirm', 403, 'origin_not_allowed', 503, 'SERVICE_UNAVAILABLE'],
  ])('%s: %i %s becomes %i %s', async (endpoint, fnStatus, errorCode, status, code) => {
    functionAnswers(fnStatus, { success: false, error_code: errorCode });

    const answer = await call(endpoint);

    expect([answer.status, answer.body.code]).toEqual([status, code]);
  });

  it('answers unavailable, and logs no token, when a function cannot be reached', async () => {
    fetchMock.mockRejectedValue(new TypeError(`fetch failed for ${TOKEN}`));

    const answer = await call('reset-password');

    expect([answer.status, answer.body.code]).toEqual([503, 'SERVICE_UNAVAILABLE']);
    expect(log.join()).not.toContain(TOKEN);
    expect(log.join()).not.toContain(PASSWORD);
    expect(answer.text).not.toContain(TOKEN);
  });

  it('never acts for the app of another company', async () => {
    mocks.db!.tables.client_apps.unshift(appRow({ id: 'other-app' }));

    await call('reset-password');

    expect(sent().headers['x-app-id']).toBe(APP_ID);
  });
});
