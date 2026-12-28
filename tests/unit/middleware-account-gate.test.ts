import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

// ── Server-side role per platform, fail closed (card #587, F14 / M10) ──────
// The proxy refuses a login whose active rows hold no web role (guide-only,
// pilgrim-only), and stops the request when the active check or the roles
// query cannot be answered, instead of letting it through.

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test-project.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';

type CookieToSet = { name: string; value: string; options?: Record<string, unknown> };
type CookieAdapter = { setAll: (cookies: CookieToSet[]) => void };
type RoleRow = { role: string[] | string | null; status: string; login_app_id: string | null };
type QueryResult<T> = { data: T; error: { code: string } | null };

let authUser: { id: string } | null = null;
let rolesResult: QueryResult<RoleRow[] | null> = { data: [], error: null };
let activeResult: QueryResult<boolean | null> = { data: true, error: null };
let actingOrgResult: QueryResult<string | null> = { data: null, error: null };
const getUser = vi.fn();
const signOut = vi.fn();
const rpc = vi.fn();
const selectedColumns = vi.fn();

function rpcResult(name: string) {
  if (name === 'is_user_active') {
    return activeResult;
  }
  if (name === 'current_acting_org_id') {
    return actingOrgResult;
  }
  return { data: null, error: null };
}

vi.mock('@supabase/ssr', () => ({
  createServerClient: (_url: string, _key: string, options: { cookies: CookieAdapter }) => ({
    auth: {
      getSession: async () => ({ data: { session: null } }),
      getUser: async () => {
        getUser();
        return { data: { user: authUser }, error: null };
      },
      signOut: async (signOutOptions?: unknown) => {
        signOut(signOutOptions);
        options.cookies.setAll([{ name: 'sb-test-auth-token', value: '', options: { maxAge: 0 } }]);
        return { error: null };
      },
    },
    rpc: async (name: string, args: unknown) => {
      rpc(name, args);
      return rpcResult(name);
    },
    from: () => ({
      select: (columns: string) => {
        selectedColumns(columns);
        return { eq: async () => rolesResult };
      },
    }),
  }),
}));

const { proxy: middleware } = await import('@/proxy');

const APP = 'https://app.rihlaah.com';

function requestFor(path: string, method = 'GET', headers: Record<string, string> = {}) {
  return new NextRequest(`${APP}${path}`, {
    method,
    headers: { host: 'app.rihlaah.com', origin: APP, ...headers },
  });
}

function signInWithRows(...rows: RoleRow[]) {
  authUser = { id: 'auth-user-1' };
  rolesResult = { data: rows, error: null };
}

function active(...role: string[]): RoleRow {
  return { role, status: 'active', login_app_id: null };
}

function inactive(...role: string[]): RoleRow {
  return { role, status: 'inactive', login_app_id: null };
}

function expectLoginRedirect(response: Response, error: string) {
  const location = new URL(response.headers.get('location') ?? '');
  expect(response.status).toBe(307);
  expect(location.pathname).toBe('/login');
  expect(location.searchParams.get('error')).toBe(error);
}

beforeEach(() => {
  vi.clearAllMocks();
  authUser = null;
  rolesResult = { data: [], error: null };
  activeResult = { data: true, error: null };
  actingOrgResult = { data: null, error: null };
});

describe('proxy — logins without a web role are refused on the server', () => {
  it.each([
    ['guide-only', [active('guide')]],
    ['pilgrim-only', [active('pilgrim')]],
    ['guide + pilgrim', [active('guide', 'pilgrim')]],
    ['guide in one org, pilgrim in another', [active('guide'), active('pilgrim')]],
    ['no users rows at all', []],
    [
      'an inactive organizer row next to an active guide row',
      [inactive('organizer'), active('guide')],
    ],
  ])('signs a %s login out of a dashboard page (local scope only)', async (_label, rows) => {
    signInWithRows(...rows);

    const response = await middleware(requestFor('/dashboard/organisator'));

    expectLoginRedirect(response, 'web_access_denied');
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(response.headers.get('set-cookie')).toContain('sb-test-auth-token=;');
  });

  it.each([
    ['guide-only', active('guide'), 'GET', '/api/trips/abc/dashboard'],
    ['pilgrim-only', active('pilgrim'), 'GET', '/api/organizer/dashboard-trips'],
    ['guide-only', active('guide'), 'POST', '/api/pilgrims'],
    ['pilgrim-only', active('pilgrim'), 'PATCH', '/api/trips/abc'],
    ['guide-only', active('guide'), 'POST', '/api/admin-org-session'],
  ])('answers a %s login on %s %s with a 403', async (_label, row, method, path) => {
    signInWithRows(row);

    const response = await middleware(requestFor(path, method));

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ code: 'WEB_ACCESS_DENIED', error: 'Geen toegang.' });
    expect(signOut).not.toHaveBeenCalled();
  });

  it('reads the status of every row with the roles', async () => {
    signInWithRows(active('organizer'));

    await middleware(requestFor('/dashboard'));

    expect(selectedColumns).toHaveBeenCalledWith('role, status, login_app_id');
  });
});

// Card #817: the backend never gives an app login a platform role; if it ever
// happened, the proxy still refuses it.
describe('proxy — the login of a company app is refused whatever its roles say', () => {
  it.each(['organizer', 'marketer', 'admin', 'guide', 'pilgrim'])('%s', async (role) => {
    signInWithRows({ ...active(role), login_app_id: 'demotravel' });

    const response = await middleware(requestFor('/api/trips'));

    expect(response.status).toBe(403);
  });
});

describe('proxy — logins with a web role keep working as before', () => {
  it.each([
    ['organizer', [active('organizer')]],
    ['organizer + guide on one row', [active('organizer', 'guide')]],
    ['guide in one org, organizer in another', [active('guide'), active('organizer')]],
    [
      'organizer + pilgrim in other orgs',
      [active('pilgrim'), active('organizer'), active('guide')],
    ],
    ['organizer next to an inactive guide row', [active('organizer'), inactive('guide')]],
  ])('lets a %s login through', async (_label, rows) => {
    signInWithRows(...rows);

    const response = await middleware(requestFor('/dashboard/organisator'));

    expect(response.headers.get('x-middleware-next')).toBe('1');
    expect(signOut).not.toHaveBeenCalled();
  });

  it('keeps a marketer + guide login on the analytics page', async () => {
    signInWithRows(active('marketer'), active('guide'));

    const response = await middleware(requestFor('/dashboard/organisator'));

    expect(response.headers.get('location')).toBe(
      `${APP}/dashboard/organisator/boekingen/analytics`,
    );
  });

  it('keeps refusing a marketer API call with the analytics-only 403', async () => {
    signInWithRows(active('marketer'));

    const response = await middleware(requestFor('/api/trips'));

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: 'Forbidden', reason: 'analytics-only' });
  });

  it('keeps sending an admin + guide login without a grant to the picker', async () => {
    signInWithRows(active('admin'), active('guide'));

    const response = await middleware(requestFor('/dashboard/organisator'));

    expect(response.headers.get('location')).toBe(`${APP}/select-organization`);
  });

  it('lets an admin with a grant through', async () => {
    signInWithRows(active('admin'));
    actingOrgResult = { data: 'org-a', error: null };

    const response = await middleware(requestFor('/dashboard/organisator'));

    expect(response.headers.get('x-middleware-next')).toBe('1');
  });

  it.each([
    ['a prefetch', { 'next-router-prefetch': '1', rsc: '1' }],
    ['an RSC navigation', { rsc: '1', 'next-router-state-tree': '%5B%5D' }],
    ['a segment prefetch', { 'next-router-segment-prefetch': '/_tree', rsc: '1' }],
  ])('lets an organizer through on %s request', async (_label, headers) => {
    signInWithRows(active('organizer'));

    const response = await middleware(requestFor('/dashboard/organisator/reizen', 'GET', headers));

    expect(response.headers.get('x-middleware-next')).toBe('1');
  });
});

describe('proxy — the account checks fail closed', () => {
  it('answers a page with the 503 page when is_user_active errors', async () => {
    signInWithRows(active('organizer'));
    activeResult = { data: null, error: { code: 'PGRST000' } };
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await middleware(requestFor('/dashboard/organisator'));

    expect(response.status).toBe(503);
    expect(response.headers.get('content-type')).toContain('text/html');
    expect(signOut).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it.each([
    ['an error', { data: null, error: { code: 'PGRST000' } }],
    ['no answer', { data: null, error: null }],
  ])('answers an API call with a 503 JSON when is_user_active gives %s', async (_l, result) => {
    signInWithRows(active('organizer'));
    activeResult = result;
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await middleware(requestFor('/api/trips', 'POST'));

    expect(response.status).toBe(503);
    expect((await response.json()).code).toBe('SERVER_UNREACHABLE');
    consoleError.mockRestore();
  });

  it.each([
    ['an error', { data: null, error: { code: '42501' } }],
    ['no data', { data: null, error: null }],
  ])('answers a page with a 503 when the roles query gives %s', async (_label, result) => {
    authUser = { id: 'auth-user-1' };
    rolesResult = result;
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await middleware(requestFor('/dashboard/organisator'));

    expect(response.status).toBe(503);
    expect(signOut).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('answers an API call with a 503 JSON when the roles query errors', async () => {
    authUser = { id: 'auth-user-1' };
    rolesResult = { data: null, error: { code: '42501' } };
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await middleware(requestFor('/api/trips/abc/dashboard'));

    expect(response.status).toBe(503);
    expect((await response.json()).code).toBe('SERVER_UNREACHABLE');
    consoleError.mockRestore();
  });

  it('still signs out a deactivated account', async () => {
    signInWithRows(inactive('organizer'));
    activeResult = { data: false, error: null };

    const response = await middleware(requestFor('/dashboard/organisator'));

    expectLoginRedirect(response, 'account_deactivated');
    expect(signOut).toHaveBeenCalledTimes(1);
  });
});

describe('proxy — paths outside the authenticated part are untouched', () => {
  it.each([
    ['/login', 'GET'],
    ['/activeren', 'GET'],
    ['/api/auth/forgot-password', 'POST'],
    ['/api/booking/create', 'POST'],
    ['/api/public/passport-update', 'POST'],
    ['/api/health/booking', 'GET'],
  ])('serves public %s (%s) to a guide-only login without checking it', async (path, method) => {
    signInWithRows(active('guide'));

    const response = await middleware(requestFor(path, method));

    expect(response.headers.get('x-middleware-next')).toBe('1');
    expect(getUser).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each(['/api/internal/send-payment-receipt', '/api/webhooks/stripe', '/api/cron/daily-checks'])(
    'passes secret-authenticated %s without a session check',
    async (path) => {
      const response = await middleware(
        requestFor(path, 'POST', { origin: 'https://test-project.supabase.co' }),
      );

      expect(response.headers.get('x-middleware-next')).toBe('1');
      expect(getUser).not.toHaveBeenCalled();
    },
  );

  it('serves the booking host without a session check', async () => {
    signInWithRows(active('guide'));
    const request = new NextRequest('https://book.rihlaah.com/api/booking/create', {
      method: 'POST',
      headers: { host: 'book.rihlaah.com', origin: 'https://product.celebrityhajj.nl' },
    });

    const response = await middleware(request);

    expect(response.headers.get('x-middleware-next')).toBe('1');
    expect(getUser).not.toHaveBeenCalled();
  });
});
