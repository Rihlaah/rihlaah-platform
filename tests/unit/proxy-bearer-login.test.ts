import { NextRequest } from 'next/server';

import { describe, expect, it, vi } from 'vitest';

import { proxy } from '@/proxy';

// Card #818: the proxy judges the cookie login and the route judges the Bearer token, so both must
// be the same login.

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test-project.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';

const COOKIE_LOGIN = 'login-organizer';
const HTTP_UNAUTHORIZED = 401;

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: COOKIE_LOGIN } }, error: null }),
      getSession: async () => ({ data: { session: null } }),
      signOut: vi.fn(),
    },
    rpc: async () => ({ data: true, error: null }),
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

function tokenOf(login: string): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'HS256' })}.${encode({ sub: login })}.sig`;
}

// A GET on this one is Stripe's redirect: signed out, it goes to the login page.
const methodOf = (path: string) => (path.endsWith('stripe-connect/authorize') ? 'POST' : 'GET');

function call(path: string, authorization?: string) {
  const headers: Record<string, string> = {
    host: 'app.rihlaah.com',
    origin: 'https://app.rihlaah.com',
  };
  if (authorization) {
    headers.authorization = authorization;
  }
  return proxy(
    new NextRequest(`https://app.rihlaah.com${path}`, { headers, method: methodOf(path) }),
  );
}

describe.each([
  '/api/organizer/stripe-connect/authorize',
  '/api/organizer/mollie-connect/authorize-url',
  '/api/organizer/bookings/b-1/amendments',
  '/api/organizer/bookings/b-1/invoices',
  '/api/organizer/bookings/b-1/notes',
  '/api/organizer/statistieken',
  '/api/pilgrims',
])('%s', (path) => {
  it('refuses a token of another login than the cookie', async () => {
    const response = await call(path, `Bearer ${tokenOf('login-pilgrim')}`);

    expect(response.status).toBe(HTTP_UNAUTHORIZED);
  });

  it.each(['Bearer not-a-token', `bearer ${tokenOf('login-pilgrim')}`])(
    'refuses %s',
    async (authorization) => {
      expect((await call(path, authorization)).status).toBe(HTTP_UNAUTHORIZED);
    },
  );

  it('lets the token of the cookie login through', async () => {
    const response = await call(path, `Bearer ${tokenOf(COOKIE_LOGIN)}`);

    expect(response.headers.get('x-middleware-next')).toBe('1');
  });

  it('leaves a request without a token to the cookie', async () => {
    expect((await call(path)).headers.get('x-middleware-next')).toBe('1');
  });
});
