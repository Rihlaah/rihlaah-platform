import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

// ── Analytics-only marketer accounts in middleware (card #186) ──────────────
// A marketer may open only the booking analytics page: every other page is
// redirected there, and every API route, page POST or server action is
// refused with a 403. The analytics data itself comes straight from Supabase
// (RLS + get_booking_analytics_* RPCs), so no API route is needed.

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test-project.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';

type CookieToSet = { name: string; value: string; options?: Record<string, unknown> };
type CookieAdapter = { setAll: (cookies: CookieToSet[]) => void };

let roleRows: { role: string[] | string | null; status: string }[] = [];
let authUser: { id: string } | null = null;
const signOut = vi.fn();
let actingOrgRpcResult: { data: string | null; error: { code: string } | null } = {
  data: null,
  error: null,
};
const auditRpc = vi.fn(async (_args: unknown) => ({ data: null, error: null }));

async function rpcFake(name: string, args: unknown) {
  if (name === 'current_acting_org_id') {
    return actingOrgRpcResult;
  }
  if (name === 'log_admin_org_session_event') {
    return auditRpc(args);
  }
  return { data: true, error: null };
}

vi.mock('@supabase/ssr', () => ({
  createServerClient: (_url: string, _key: string, options: { cookies: CookieAdapter }) => ({
    auth: {
      getSession: async () => ({ data: { session: null } }),
      getUser: async () => ({ data: { user: authUser } }),
      signOut: async () => {
        signOut();
        options.cookies.setAll([{ name: 'sb-test-auth-token', value: '', options: { maxAge: 0 } }]);
        return { error: null };
      },
    },
    rpc: rpcFake,
    from: () => ({
      select: () => ({
        eq: async () => ({ data: roleRows, error: null }),
      }),
    }),
  }),
}));

const { proxy: middleware } = await import('@/proxy');

function requestFor(
  path: string,
  method = 'GET',
  headers: Record<string, string> = {},
): NextRequest {
  return new NextRequest(`https://app.rihlaah.com${path}`, {
    method,
    headers: { host: 'app.rihlaah.com', ...headers },
  });
}

function signInWith(...rows: string[][]) {
  authUser = { id: 'auth-user-1' };
  roleRows = rows.map((role) => ({ role, status: 'active', login_app_id: null }));
}

const ANALYTICS_URL = 'https://app.rihlaah.com/dashboard/organisator/boekingen/analytics';

beforeEach(() => {
  signOut.mockReset();
  authUser = null;
  roleRows = [];
  actingOrgRpcResult = { data: null, error: null };
  auditRpc.mockClear();
});

describe('middleware — marketer accounts', () => {
  it.each([
    '/dashboard/organisator/boekingen/analytics',
    '/dashboard/organisator/boekingen/analytics/',
  ])('lets %s through', async (path) => {
    signInWith(['marketer']);

    const response = await middleware(requestFor(path));

    expect(response.headers.get('x-middleware-next')).toBe('1');
  });

  it.each([
    '/',
    '/dashboard',
    '/dashboard/organisator',
    '/dashboard/organisator/reizen',
    '/dashboard/organisator/boekingen/overzicht',
    '/dashboard/organisator/pelgrims',
    '/dashboard/organisator/mijn-organisatie',
    '/select-organization',
  ])('redirects %s to the analytics page', async (path) => {
    signInWith(['marketer']);

    const response = await middleware(requestFor(path));

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe(ANALYTICS_URL);
    expect(signOut).not.toHaveBeenCalled();
  });

  it.each([
    ['/api/trips/abc/dashboard', 'GET'],
    ['/api/organizer/dashboard-trips', 'GET'],
    ['/api/organisaties/org-a', 'GET'],
    ['/api/pilgrims', 'POST'],
    ['/api/admin-org-session', 'POST'],
  ])('answers %s (%s) with a 403', async (path, method) => {
    signInWith(['marketer']);

    const response = await middleware(requestFor(path, method));

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: 'Forbidden', reason: 'analytics-only' });
  });

  it('refuses a POST to the analytics page', async () => {
    signInWith(['marketer']);

    const response = await middleware(
      requestFor('/dashboard/organisator/boekingen/analytics', 'POST'),
    );

    expect(response.status).toBe(403);
  });

  it('refuses a server action sent with a GET-looking page path', async () => {
    signInWith(['marketer']);

    const response = await middleware(
      requestFor('/dashboard/organisator/boekingen/analytics', 'GET', { 'next-action': 'abc123' }),
    );

    expect(response.status).toBe(403);
  });

  it('still reaches the public auth routes', async () => {
    signInWith(['marketer']);

    const response = await middleware(requestFor('/api/auth/logout', 'POST'));

    expect(response.headers.get('x-middleware-next')).toBe('1');
  });

  it('keeps organizer access for an account that is also an organizer', async () => {
    signInWith(['organizer'], ['marketer']);

    const response = await middleware(requestFor('/dashboard/organisator/reizen'));

    expect(response.headers.get('x-middleware-next')).toBe('1');
  });
});
