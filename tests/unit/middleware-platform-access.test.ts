import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

// ── Platform access gate in middleware (cards #279 / #281) ───────────────────
// Every authenticated request runs the account's roles through
// resolvePlatformAccess. An admin (also admin + organizer) may only act
// through an org grant: without one it reaches just the organization picker
// and its API; with one it passes, and its mutations are audited.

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

function requestFor(path: string, method = 'GET'): NextRequest {
  return new NextRequest(`https://app.rihlaah.com${path}`, {
    method,
    headers: { host: 'app.rihlaah.com' },
  });
}

function grantActingOrg(organizationId: string) {
  actingOrgRpcResult = { data: organizationId, error: null };
}

function signInWith(...rows: string[][]) {
  authUser = { id: 'auth-user-1' };
  roleRows = rows.map((role) => ({ role, status: 'active', login_app_id: null }));
}

beforeEach(() => {
  signOut.mockReset();
  authUser = null;
  roleRows = [];
  actingOrgRpcResult = { data: null, error: null };
  auditRpc.mockClear();
});

describe('middleware — admin accounts without an org grant', () => {
  it.each([[['admin']], [['admin', 'organizer']]])(
    'redirects a %j page request to the organization picker',
    async (roles) => {
      signInWith(roles);

      const response = await middleware(requestFor('/dashboard/organisator'));

      expect(response.status).toBe(307);
      expect(response.headers.get('location')).toBe('https://app.rihlaah.com/select-organization');
      expect(signOut).not.toHaveBeenCalled();
    },
  );

  it('redirects an admin role held on another organization row', async () => {
    signInWith(['organizer'], ['admin']);

    const response = await middleware(requestFor('/dashboard/organisator?tab=1'));

    expect(response.headers.get('location')).toBe('https://app.rihlaah.com/select-organization');
  });

  it('treats a failing grant lookup as no grant', async () => {
    signInWith(['admin']);
    actingOrgRpcResult = { data: 'org-a', error: { code: '500' } };

    const response = await middleware(requestFor('/dashboard/organisator'));

    expect(response.headers.get('location')).toBe('https://app.rihlaah.com/select-organization');
  });

  it.each(['/api/admin/users', '/api/trips/abc/dashboard', '/api/admin-org-sessionx'])(
    'answers %s with a 403 naming the missing grant',
    async (path) => {
      signInWith(['admin', 'organizer']);

      const response = await middleware(requestFor(path));

      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: 'Forbidden', reason: 'org-grant-required' });
      expect(signOut).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['/select-organization', 'GET'],
    ['/api/admin-org-session', 'POST'],
    ['/api/admin-org-session/organizations', 'GET'],
  ])('lets the admin reach %s (%s)', async (path, method) => {
    signInWith(['admin']);

    const response = await middleware(requestFor(path, method));

    expect(response.headers.get('x-middleware-next')).toBe('1');
    expect(auditRpc).not.toHaveBeenCalled();
  });
});

describe('middleware — admin accounts with an org grant', () => {
  it('lets a page request through', async () => {
    signInWith(['admin']);
    grantActingOrg('org-a');

    const response = await middleware(requestFor('/dashboard/organisator'));

    expect(response.headers.get('x-middleware-next')).toBe('1');
    expect(auditRpc).not.toHaveBeenCalled();
  });

  it('audits a mutation with its method and path', async () => {
    signInWith(['admin']);
    grantActingOrg('org-a');

    const response = await middleware(requestFor('/api/trips', 'POST'));

    expect(response.headers.get('x-middleware-next')).toBe('1');
    expect(auditRpc).toHaveBeenCalledWith({
      p_method: 'POST',
      p_path: '/api/trips',
      p_status: null,
    });
  });

  it('does not audit the grant API itself', async () => {
    signInWith(['admin']);
    grantActingOrg('org-a');

    await middleware(requestFor('/api/admin-org-session', 'DELETE'));

    expect(auditRpc).not.toHaveBeenCalled();
  });

  it('never blocks the request when the audit write fails', async () => {
    signInWith(['admin']);
    grantActingOrg('org-a');
    auditRpc.mockRejectedValueOnce(new Error('network'));
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await middleware(requestFor('/api/trips/abc', 'PATCH'));

    expect(response.headers.get('x-middleware-next')).toBe('1');
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('lets the admin back onto the picker to switch organizations', async () => {
    signInWith(['admin']);
    grantActingOrg('org-a');

    const response = await middleware(requestFor('/select-organization'));

    expect(response.headers.get('x-middleware-next')).toBe('1');
  });
});

describe('middleware — non-admin accounts are unchanged', () => {
  it('lets an organizer through', async () => {
    signInWith(['organizer']);

    const response = await middleware(requestFor('/dashboard/organisator'));

    expect(response.headers.get('x-middleware-next')).toBe('1');
    expect(signOut).not.toHaveBeenCalled();
  });

  it('lets a multi-org organizer through', async () => {
    signInWith(['organizer'], ['organizer', 'guide']);

    const response = await middleware(requestFor('/api/trips/abc/dashboard'));

    expect(response.headers.get('x-middleware-next')).toBe('1');
  });

  it('sends an organizer asking for the organization picker to /dashboard', async () => {
    signInWith(['organizer']);

    const response = await middleware(requestFor('/select-organization'));

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('https://app.rihlaah.com/dashboard');
  });

  it('never audits an organizer mutation', async () => {
    signInWith(['organizer']);

    await middleware(requestFor('/api/trips', 'POST'));

    expect(auditRpc).not.toHaveBeenCalled();
  });

  // Card #587 (F14): the proxy refuses a guide-only session itself now;
  // middleware-account-gate.test.ts covers the whole rule.
  it('signs a guide-only session out to the login page', async () => {
    signInWith(['guide']);

    const response = await middleware(requestFor('/dashboard'));

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe(
      'https://app.rihlaah.com/login?error=web_access_denied',
    );
    expect(signOut).toHaveBeenCalled();
  });

  it('still answers an unauthenticated API call with 401', async () => {
    const response = await middleware(requestFor('/api/trips/abc/dashboard'));

    expect(response.status).toBe(401);
  });

  it('does not run the gate on public routes', async () => {
    signInWith(['admin']);

    const response = await middleware(requestFor('/login'));

    expect(response.headers.get('x-middleware-next')).toBe('1');
    expect(signOut).not.toHaveBeenCalled();
  });
});
