import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

// ── Platform access gate in middleware (card #279) ───────────────────────────
// Every authenticated request runs the account's roles through
// resolvePlatformAccess: admins (also admin + organizer) are signed out and
// sent to /login on pages, and get a 403 on /api/*.

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test-project.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';

type CookieToSet = { name: string; value: string; options?: Record<string, unknown> };
type CookieAdapter = { setAll: (cookies: CookieToSet[]) => void };

let roleRows: { role: string[] | string | null }[] = [];
let authUser: { id: string } | null = null;
const signOut = vi.fn();

vi.mock('@supabase/ssr', () => ({
  createServerClient: (_url: string, _key: string, options: { cookies: CookieAdapter }) => ({
    auth: {
      getUser: async () => ({ data: { user: authUser } }),
      signOut: async () => {
        signOut();
        options.cookies.setAll([{ name: 'sb-test-auth-token', value: '', options: { maxAge: 0 } }]);
        return { error: null };
      },
    },
    rpc: async () => ({ data: true, error: null }),
    from: () => ({
      select: () => ({
        eq: async () => ({ data: roleRows, error: null }),
      }),
    }),
  }),
}));

const { middleware } = await import('@/middleware');

function requestFor(path: string): NextRequest {
  return new NextRequest(`https://app.rihlaah.com${path}`, {
    headers: { host: 'app.rihlaah.com' },
  });
}

function signInWith(...rows: string[][]) {
  authUser = { id: 'auth-user-1' };
  roleRows = rows.map((role) => ({ role }));
}

beforeEach(() => {
  signOut.mockReset();
  authUser = null;
  roleRows = [];
});

describe('middleware — admin accounts are blocked from the platform', () => {
  it.each([[['admin']], [['admin', 'organizer']]])(
    'signs %j out and redirects a page request to /login with the reason',
    async (roles) => {
      signInWith(roles);

      const response = await middleware(requestFor('/dashboard/organisator'));

      expect(response.status).toBe(307);
      expect(response.headers.get('location')).toBe(
        'https://app.rihlaah.com/login?error=admin-use-admin-app',
      );
      expect(signOut).toHaveBeenCalledOnce();
    },
  );

  it('carries the cleared session cookie onto the redirect', async () => {
    signInWith(['admin']);

    const response = await middleware(requestFor('/dashboard'));

    expect(response.cookies.get('sb-test-auth-token')?.value).toBe('');
  });

  it('no longer lets an admin into /dashboard/admin', async () => {
    signInWith(['admin']);

    const response = await middleware(requestFor('/dashboard/admin'));

    expect(response.headers.get('location')).toBe(
      'https://app.rihlaah.com/login?error=admin-use-admin-app',
    );
  });

  it('blocks an admin role held on another organization row', async () => {
    signInWith(['organizer'], ['admin']);

    const response = await middleware(requestFor('/dashboard/organisator'));

    expect(response.headers.get('location')).toBe(
      'https://app.rihlaah.com/login?error=admin-use-admin-app',
    );
  });

  it.each(['/api/admin/users', '/api/trips/abc/dashboard'])(
    'answers %s with a 403 JSON for an admin',
    async (path) => {
      signInWith(['admin', 'organizer']);

      const response = await middleware(requestFor(path));

      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: 'Forbidden' });
      expect(signOut).not.toHaveBeenCalled();
    },
  );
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

  it('leaves a guide-only session to the login gate, as before', async () => {
    signInWith(['guide']);

    const response = await middleware(requestFor('/dashboard'));

    expect(response.headers.get('x-middleware-next')).toBe('1');
    expect(signOut).not.toHaveBeenCalled();
  });

  it('keeps an organizer out of the retired admin pages', async () => {
    signInWith(['organizer']);

    const response = await middleware(requestFor('/dashboard/admin/organisaties'));

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('https://app.rihlaah.com/dashboard');
    expect(signOut).not.toHaveBeenCalled();
  });

  it('answers an organizer on /api/admin with a 403', async () => {
    signInWith(['organizer']);

    const response = await middleware(requestFor('/api/admin/organisaties'));

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: 'Forbidden' });
  });

  it('still answers an unauthenticated API call with 401', async () => {
    const response = await middleware(requestFor('/api/trips/abc/dashboard'));

    expect(response.status).toBe(401);
  });

  it('does not run the gate on public routes', async () => {
    signInWith(['admin']);

    const response = await middleware(requestFor('/login?error=admin-use-admin-app'));

    expect(response.headers.get('x-middleware-next')).toBe('1');
    expect(signOut).not.toHaveBeenCalled();
  });
});
