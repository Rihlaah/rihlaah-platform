// @vitest-environment node
import { NextResponse } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeDb, type FakeDb, fakeSupabaseClient } from './fake-site-db';
import {
  KEY_ID,
  ORG_ID,
  segment,
  SITE_ID,
  SITE_KEY,
  siteRequest,
  siteTables,
  UNKNOWN_SITE_KEY,
} from './site-fixtures';

import type { SiteRouteHandler } from '@/lib/services/sites/with-site-auth';

// Card #756 (CONTRACT §3-4): withSiteAuth is the only way a site route gets
// its context. The organisation comes from the key, never from the request.

const mocks = vi.hoisted(() => ({
  db: null as FakeDb | null,
  consumeSharedRateLimit: vi.fn(),
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));

vi.mock('@/lib/helpers/shared-rate-limit', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  consumeSharedRateLimit: mocks.consumeSharedRateLimit,
}));

const { withSiteAuth } = await import('@/lib/services/sites/with-site-auth');

const handler = vi.fn<SiteRouteHandler<Record<string, never>>>(async () =>
  NextResponse.json({ ok: true }),
);
const route = withSiteAuth(handler);

function call(init: Parameters<typeof siteRequest>[1] = {}) {
  return route(siteRequest('/config', init), segment({}));
}

beforeEach(() => {
  mocks.db = createFakeDb(siteTables());
  mocks.consumeSharedRateLimit
    .mockReset()
    .mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  handler.mockClear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function expectInvalidKey(response: Response) {
  expect(response.status).toBe(401);
  expect(await response.json()).toEqual({
    code: 'SITE_KEY_INVALID',
    error: 'The site key is missing or not valid.',
  });
  expect(handler).not.toHaveBeenCalled();
}

describe('withSiteAuth — refused keys', () => {
  it('refuses a request without an Authorization header', async () => {
    await expectInvalidKey(await call({ key: null }));
  });

  it.each([
    ['too short', 'rsk_short'],
    ['wrong prefix', `sk_${'A'.repeat(44)}`],
    ['a character outside base64url', `rsk_${'A'.repeat(42)}+`],
    ['one character too many', `${SITE_KEY}A`],
  ])('refuses a malformed key (%s) without a database read', async (_label, key) => {
    const from = vi.spyOn(mocks.db!.tables, 'site_api_keys', 'get');

    await expectInvalidKey(await call({ key }));
    expect(from).not.toHaveBeenCalled();
  });

  it('refuses a non-Bearer scheme', async () => {
    const request = siteRequest('/config', {
      key: null,
      headers: { authorization: `Basic ${SITE_KEY}` },
    });

    await expectInvalidKey(await route(request, segment({})));
  });

  it('refuses an unknown key', async () => {
    await expectInvalidKey(await call({ key: UNKNOWN_SITE_KEY }));
  });

  it('refuses a revoked key', async () => {
    mocks.db = createFakeDb(siteTables({ key: { revoked_at: '2026-12-01T00:00:00Z' } }));

    await expectInvalidKey(await call());
  });

  it('counts every refused key in the sites-auth-fail bucket of the caller IP', async () => {
    await call({ key: UNKNOWN_SITE_KEY, headers: { 'x-forwarded-for': '203.0.113.9, 10.0.0.1' } });

    expect(mocks.consumeSharedRateLimit).toHaveBeenCalledWith({
      bucket: 'sites-auth-fail',
      clientIp: '203.0.113.9',
      limit: 30,
      windowSeconds: 900,
    });
  });

  it('answers 429 once the caller IP used up its failed attempts', async () => {
    mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 120 });

    const response = await call({ key: UNKNOWN_SITE_KEY });

    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe('120');
    expect(await response.json()).toMatchObject({ code: 'RATE_LIMITED', retry_after_seconds: 120 });
  });

  it('does not count a valid key as a failed attempt', async () => {
    await call();

    expect(mocks.consumeSharedRateLimit).not.toHaveBeenCalled();
  });
});

describe('withSiteAuth — keys of a site that may not use the API', () => {
  async function expectDisabled(response: Response) {
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      code: 'SITE_API_DISABLED',
      error: 'The site API is not enabled for this site.',
    });
    expect(handler).not.toHaveBeenCalled();
    expect(mocks.consumeSharedRateLimit).not.toHaveBeenCalled();
  }

  it('refuses a disabled site', async () => {
    mocks.db = createFakeDb(siteTables({ site: { status: 'disabled' } }));
    await expectDisabled(await call());
  });

  it('refuses a site in reverse_proxy mode', async () => {
    mocks.db = createFakeDb(siteTables({ site: { integration_mode: 'reverse_proxy' } }));
    await expectDisabled(await call());
  });

  it('refuses a site of an inactive organisation', async () => {
    mocks.db = createFakeDb(siteTables({ organization: { status: 'inactive' } }));
    await expectDisabled(await call());
  });

  it('refuses a key whose site row belongs to another organisation', async () => {
    mocks.db = createFakeDb(siteTables({ site: { organization_id: 'not-the-key-org' } }));

    await expectInvalidKey(await call());
  });
});

describe('withSiteAuth — database faults', () => {
  it('answers 500 (not 401) when the key lookup fails, and counts no failed attempt', async () => {
    mocks.db!.failing.add('site_api_keys');

    const response = await call();

    expect(response.status).toBe(500);
    expect((await response.json()).code).toBe('INTERNAL');
    expect(mocks.consumeSharedRateLimit).not.toHaveBeenCalled();
  });

  it('answers 500 when the site lookup fails', async () => {
    mocks.db!.failing.add('sites');

    expect((await call()).status).toBe(500);
  });
});

describe('withSiteAuth — a valid key', () => {
  it('passes the site of the key, never a value from the request', async () => {
    await call({ headers: { 'x-organization-id': 'attacker-org' } });

    expect(handler).toHaveBeenCalledTimes(1);
    const context = handler.mock.calls[0]![1];
    expect(context.site).toEqual({
      siteId: SITE_ID,
      organizationId: ORG_ID,
      siteName: 'DemoTravel',
      baseUrls: ['https://test.demotravel.nl'],
    });
  });

  it('uses the forwarded visitor IP for rate limits', async () => {
    await call({ headers: { 'x-rihlaah-visitor-ip': '2001:db8::1' } });

    expect(handler.mock.calls[0]![1].visitorIdentity).toBe('2001:db8::1');
  });

  it.each([undefined, 'not-an-ip', '1.2.3.4, 5.6.7.8'])(
    'falls back to the site when the visitor IP is %s',
    async (value) => {
      await call({ headers: value ? { 'x-rihlaah-visitor-ip': value } : {} });

      expect(handler.mock.calls[0]![1].visitorIdentity).toBe(`site:${SITE_ID}`);
    },
  );

  it('answers in the visitor language, else the organisation default', async () => {
    await call({ headers: { 'accept-language': 'en-GB,en;q=0.8' } });
    await call();

    expect(handler.mock.calls[0]![1].errors.locale).toBe('en');
    expect(handler.mock.calls[1]![1].errors.locale).toBe('nl');
  });

  it('marks the answer uncacheable and sets no cookie', async () => {
    const response = await call();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('set-cookie')).toBeNull();
  });

  it('answers a generic 500 when the handler throws', async () => {
    handler.mockRejectedValueOnce(new Error('relation "x" does not exist'));

    const response = await call();

    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body.code).toBe('INTERNAL');
    expect(JSON.stringify(body)).not.toContain('relation');
  });
});

describe('withSiteAuth — last_used_at', () => {
  function lastUsedUpdates() {
    return mocks.db!.updates.filter((update) => update.table === 'site_api_keys');
  }

  it('records the first use of a key', async () => {
    await call();

    expect(lastUsedUpdates()).toHaveLength(1);
    expect(lastUsedUpdates()[0].filters).toEqual([['id', KEY_ID]]);
  });

  it('does not write again within five minutes', async () => {
    const recent = new Date(Date.now() - 60_000).toISOString();
    mocks.db = createFakeDb(siteTables({ key: { last_used_at: recent } }));

    await call();

    expect(lastUsedUpdates()).toHaveLength(0);
  });

  it('writes again after five minutes', async () => {
    const stale = new Date(Date.now() - 6 * 60_000).toISOString();
    mocks.db = createFakeDb(siteTables({ key: { last_used_at: stale } }));

    await call();

    expect(lastUsedUpdates()).toHaveLength(1);
  });
});

describe('withSiteAuth — the plaintext key', () => {
  it('never appears in a log line or an answer', async () => {
    const logged: unknown[] = [];
    for (const level of ['log', 'info', 'warn', 'error'] as const) {
      vi.spyOn(console, level).mockImplementation((...args) => logged.push(args));
    }
    mocks.db!.failing.add('sites');

    const responses = [await call(), await call({ key: UNKNOWN_SITE_KEY })];
    handler.mockRejectedValueOnce(new Error('boom'));
    mocks.db!.failing.delete('sites');
    responses.push(await call());

    const everything =
      JSON.stringify(logged) + (await Promise.all(responses.map((r) => r.text()))).join();
    expect(everything).not.toContain(SITE_KEY.slice(4));
    expect(everything).not.toContain(UNKNOWN_SITE_KEY.slice(4));
  });
});
