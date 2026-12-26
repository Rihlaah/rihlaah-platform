import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { LAST_ACTIVITY_COOKIE } from '@/lib/auth/session-limits/activity-cookie';
import { ABSOLUTE_LIMIT_MS, IDLE_LIMIT_MS } from '@/lib/auth/session-limits/limits';

import { proxy } from '@/proxy';

// Session limits (8 hours idle, 7 days since sign-in) in the proxy.

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test-project.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';

const NOW = 1_800_000_000_000;

const authMock = vi.hoisted(() => ({
  signOut: vi.fn(),
  getUser: vi.fn(),
  getSession: vi.fn(),
}));

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: authMock,
    rpc: vi.fn(async () => ({ data: true, error: null })),
    from: () => ({
      select: () => ({
        eq: async () => ({
          data: [{ role: 'organizer', login_app_id: null, status: 'active' }],
          error: null,
        }),
      }),
    }),
  }),
}));

function accessTokenSignedInAgo(ageMs: number): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const timestamp = Math.floor((NOW - ageMs) / 1000);
  const claims = { sub: 'user-1', amr: [{ method: 'password', timestamp }] };
  return `${encode({ alg: 'HS256' })}.${encode(claims)}.sig`;
}

function signIn(ageMs: number) {
  authMock.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
  authMock.getSession.mockResolvedValue({
    data: { session: { access_token: accessTokenSignedInAgo(ageMs) } },
  });
}

function request(
  path: string,
  init: { cookie?: string; headers?: Record<string, string>; method?: string } = {},
) {
  const headers = {
    host: 'app.rihlaah.com',
    ...init.headers,
    ...(init.cookie ? { cookie: init.cookie } : {}),
  };
  return new NextRequest(`https://app.rihlaah.com${path}`, {
    method: init.method ?? 'GET',
    headers,
  });
}

const activityCookie = (ageMs: number) => `${LAST_ACTIVITY_COOKIE}=${NOW - ageMs}`;

describe('proxy session limits', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    vi.clearAllMocks();
    authMock.signOut.mockResolvedValue({ error: null });
  });

  it('lets a recent session through and refreshes the activity cookie on a page', async () => {
    signIn(1000);
    const response = await proxy(
      request('/dashboard/organisator', { cookie: activityCookie(1000) }),
    );

    expect(response.headers.get('location')).toBeNull();
    expect(response.cookies.get(LAST_ACTIVITY_COOKIE)?.value).toBe(String(NOW));
    expect(authMock.signOut).not.toHaveBeenCalled();
  });

  it('starts the activity cookie for an existing session without one', async () => {
    signIn(1000);
    const response = await proxy(request('/dashboard/organisator'));

    expect(response.cookies.get(LAST_ACTIVITY_COOKIE)?.value).toBe(String(NOW));
    expect(authMock.signOut).not.toHaveBeenCalled();
  });

  it('signs out locally and sends an idle page visitor to the login with the reason', async () => {
    signIn(1000);
    const response = await proxy(
      request('/dashboard/organisator/reizen', { cookie: activityCookie(IDLE_LIMIT_MS + 1) }),
    );

    const location = new URL(response.headers.get('location') ?? '');
    expect(location.pathname).toBe('/login');
    expect(location.searchParams.get('error')).toBe('session_idle');
    expect(location.searchParams.get('next')).toBe('/dashboard/organisator/reizen');
    expect(authMock.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(response.cookies.get(LAST_ACTIVITY_COOKIE)?.value ?? '').toBe('');
  });

  it('signs out a session older than the absolute limit, however active', async () => {
    signIn(ABSOLUTE_LIMIT_MS + 1000);
    const response = await proxy(request('/dashboard', { cookie: activityCookie(1000) }));

    const location = new URL(response.headers.get('location') ?? '');
    expect(location.searchParams.get('error')).toBe('session_max_age');
    expect(authMock.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('answers an API call from an over-limit session with the 401 of a missing session', async () => {
    signIn(1000);
    const response = await proxy(
      request('/api/organizer/trips', { cookie: activityCookie(IDLE_LIMIT_MS + 1) }),
    );

    expect(response.status).toBe(401);
    expect((await response.json()).code).toBe('SESSION_EXPIRED');
    expect(authMock.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('never signs out on a prefetch, and does not refresh the cookie there', async () => {
    signIn(ABSOLUTE_LIMIT_MS + 1000);
    const response = await proxy(
      request('/dashboard', {
        cookie: activityCookie(IDLE_LIMIT_MS + 1),
        headers: { 'next-router-prefetch': '1' },
      }),
    );

    expect(response.headers.get('location')).toBeNull();
    expect(authMock.signOut).not.toHaveBeenCalled();
    expect(response.cookies.get(LAST_ACTIVITY_COOKIE)).toBeUndefined();
  });

  it('ignores the limits for a Bearer-token request', async () => {
    signIn(ABSOLUTE_LIMIT_MS + 1000);
    const response = await proxy(
      request('/api/organizer/trips', {
        cookie: activityCookie(IDLE_LIMIT_MS + 1),
        headers: { authorization: `Bearer ${accessTokenSignedInAgo(0)}` },
      }),
    );

    expect(response.status).not.toBe(401);
    expect(authMock.signOut).not.toHaveBeenCalled();
  });

  it('does not refresh the cookie on an API call', async () => {
    signIn(1000);
    const response = await proxy(request('/api/organizer/trips', { cookie: activityCookie(1000) }));

    expect(response.cookies.get(LAST_ACTIVITY_COOKIE)).toBeUndefined();
  });

  it('clears the activity cookie when the login page loads', async () => {
    const response = await proxy(request('/login', { cookie: activityCookie(IDLE_LIMIT_MS + 1) }));

    expect(response.cookies.get(LAST_ACTIVITY_COOKIE)?.value ?? '').toBe('');
    expect(authMock.getUser).not.toHaveBeenCalled();
  });
});
