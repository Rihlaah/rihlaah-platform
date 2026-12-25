import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

// ── Cross-site API mutations on the session cookie (card #587, M3) ─────────
// A POST/PUT/PATCH/DELETE to /api/** that carries the Supabase session cookie
// must come from the host the browser addressed. The refusal is answered
// before the session is read; everything else keeps its current behaviour.

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test-project.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';

const getUser = vi.fn();

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: null } }),
      getUser: async () => {
        getUser();
        return { data: { user: { id: 'auth-user-1' } }, error: null };
      },
      signOut: async () => ({ error: null }),
    },
    rpc: async (name: string) => ({ data: name === 'is_user_active' ? true : null, error: null }),
    from: () => ({
      select: () => ({
        eq: async () => ({
          data: [{ role: ['organizer'], login_app_id: null, status: 'active' }],
          error: null,
        }),
      }),
    }),
  }),
}));

const { proxy: middleware } = await import('@/proxy');

const APP = 'https://app.rihlaah.com';
const FOREIGN = 'https://evil.example';
const SESSION_COOKIE = 'sb-test-project-auth-token=base64-session';
const CHUNKED_SESSION_COOKIE =
  'sb-test-project-auth-token.0=part0; sb-test-project-auth-token.1=p1';

interface Call {
  path?: string;
  method?: string;
  headers?: Record<string, string>;
}

function requestFor({ path = '/api/trips', method = 'POST', headers = {} }: Call) {
  return new NextRequest(`${APP}${path}`, {
    method,
    headers: { host: 'app.rihlaah.com', cookie: SESSION_COOKIE, ...headers },
  });
}

async function expectRefused(response: Response) {
  expect(response.status).toBe(403);
  expect(await response.json()).toEqual({
    code: 'ORIGIN_NOT_ALLOWED',
    error: 'Dit verzoek is geweigerd.',
  });
  expect(response.headers.get('content-security-policy')).toBeTruthy();
}

function expectPassed(response: Response) {
  expect(response.headers.get('x-middleware-next')).toBe('1');
}

beforeEach(() => {
  getUser.mockClear();
});

describe('proxy — cookie session + state-changing API call', () => {
  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])(
    'refuses %s from a foreign Origin',
    async (method) => {
      const response = await middleware(requestFor({ method, headers: { origin: FOREIGN } }));

      await expectRefused(response);
      expect(getUser).not.toHaveBeenCalled();
    },
  );

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])(
    'lets %s from its own Origin through',
    async (method) => {
      const response = await middleware(requestFor({ method, headers: { origin: APP } }));

      expectPassed(response);
    },
  );

  it.each([
    'https://book.rihlaah.com',
    'https://product.celebrityhajj.nl',
    'https://staging.app.rihlaah.com',
    'null',
  ])('refuses Origin %s', async (origin) => {
    await expectRefused(await middleware(requestFor({ headers: { origin } })));
  });

  it('refuses a chunked session cookie from a foreign Origin', async () => {
    const headers = { origin: FOREIGN, cookie: CHUNKED_SESSION_COOKIE };

    await expectRefused(await middleware(requestFor({ headers })));
  });

  it('refuses a cookie + bearer call from a foreign Origin (the cookie may be what counts)', async () => {
    const headers = { origin: FOREIGN, authorization: 'Bearer token' };

    await expectRefused(await middleware(requestFor({ headers })));
  });

  it('compares with the forwarded host the browser addressed', async () => {
    const headers = {
      origin: APP,
      host: 'internal.vercel.app',
      'x-forwarded-host': 'app.rihlaah.com',
    };

    expectPassed(await middleware(requestFor({ headers })));
  });

  it('refuses a cookie-authenticated organizer route under the public /api/auth prefix', async () => {
    const response = await middleware(
      requestFor({ path: '/api/auth/create-user', headers: { origin: FOREIGN } }),
    );

    await expectRefused(response);
  });
});

describe('proxy — no Origin header', () => {
  it('refuses Sec-Fetch-Site: cross-site', async () => {
    await expectRefused(
      await middleware(requestFor({ headers: { 'sec-fetch-site': 'cross-site' } })),
    );
  });

  it.each(['same-origin', 'same-site', 'none'])('lets Sec-Fetch-Site: %s through', async (site) => {
    expectPassed(await middleware(requestFor({ headers: { 'sec-fetch-site': site } })));
  });

  it('lets an old or non-browser client without either header through', async () => {
    expectPassed(await middleware(requestFor({})));
  });
});

describe('proxy — requests the rule leaves alone', () => {
  it.each(['GET', 'HEAD'])('a %s from a foreign Origin', async (method) => {
    expectPassed(await middleware(requestFor({ method, headers: { origin: FOREIGN } })));
  });

  it('a bearer-only call without a session cookie', async () => {
    const headers = { origin: FOREIGN, authorization: 'Bearer token', cookie: '' };

    const response = await middleware(requestFor({ headers }));

    expect(response.status).not.toBe(403);
  });

  it('a call whose only Supabase cookie is the PKCE verifier', async () => {
    const headers = { origin: FOREIGN, cookie: 'sb-test-project-auth-token-code-verifier=v' };

    const response = await middleware(requestFor({ headers }));

    expect(response.status).not.toBe(403);
  });

  it('a Server Action (page POST) — Next.js checks its Origin itself', async () => {
    const headers = { origin: FOREIGN, 'next-action': 'abc123' };

    const response = await middleware(
      requestFor({ path: '/dashboard/organisator/reizen', headers }),
    );

    expectPassed(response);
  });

  it.each([
    '/api/internal/send-payment-receipt',
    '/api/webhooks/stripe',
    '/api/cron/daily-checks',
    '/api/booking/create',
    '/api/booking/abc/checkout',
    '/api/public/passport-update',
    '/api/health/booking',
  ])('%s with a cookie and a foreign Origin', async (path) => {
    const headers = { origin: FOREIGN, 'sec-fetch-site': 'cross-site' };

    expectPassed(await middleware(requestFor({ path, headers })));
  });

  it('the booking flow on a custom domain', async () => {
    const request = new NextRequest('https://product.celebrityhajj.nl/api/booking/create', {
      method: 'POST',
      headers: {
        host: 'product.celebrityhajj.nl',
        origin: 'https://celebrityhajj.nl',
        cookie: SESSION_COOKIE,
      },
    });
    vi.stubEnv('BOOKING_CUSTOM_DOMAINS', 'product.celebrityhajj.nl=celebrity-holidays-hajj');

    const response = await middleware(request);

    vi.unstubAllEnvs();
    expectPassed(response);
  });
});
