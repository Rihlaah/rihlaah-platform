import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const signOutMock = vi.fn();
const exchangeCodeForSessionMock = vi.fn();

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: {
      signOut: (...args: unknown[]) => signOutMock(...args),
      exchangeCodeForSession: (...args: unknown[]) => exchangeCodeForSessionMock(...args),
    },
  }),
}));

function makeRequest(path: string): NextRequest {
  return new NextRequest(`https://preview.test${path}`);
}

beforeEach(() => {
  signOutMock.mockReset().mockResolvedValue({ error: null });
  exchangeCodeForSessionMock.mockReset();
});

describe('GET /auth/callback', () => {
  it('forwards a provider error straight to /login without exchanging a code', async () => {
    const { GET } = await import('@/app/auth/callback/route');

    const response = await GET(
      makeRequest('/auth/callback?error=access_denied&error_description=User+cancelled'),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe(
      'https://preview.test/login?error=access_denied&error_description=User%20cancelled',
    );
    expect(exchangeCodeForSessionMock).not.toHaveBeenCalled();
  });

  it('redirects to /login?error=auth_code_error when the code exchange fails', async () => {
    exchangeCodeForSessionMock.mockResolvedValue({ error: { message: 'invalid code' } });

    const { GET } = await import('@/app/auth/callback/route');
    const response = await GET(makeRequest('/auth/callback?code=INVALID_CODE'));

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe(
      'https://preview.test/login?error=auth_code_error',
    );
  });

  it('redirects to /login?error=auth_code_error when there is no code and no error', async () => {
    const { GET } = await import('@/app/auth/callback/route');
    const response = await GET(makeRequest('/auth/callback'));

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe(
      'https://preview.test/login?error=auth_code_error',
    );
    expect(exchangeCodeForSessionMock).not.toHaveBeenCalled();
  });

  it('sanitizes a `next` value starting with // to prevent an open redirect', async () => {
    exchangeCodeForSessionMock.mockResolvedValue({ error: null });

    const { GET } = await import('@/app/auth/callback/route');
    const response = await GET(makeRequest('/auth/callback?code=GOOD_CODE&next=//evil.com/steal'));

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('https://preview.test/dashboard');
  });

  it('honors a valid relative `next` path on a successful exchange', async () => {
    exchangeCodeForSessionMock.mockResolvedValue({ error: null });

    const { GET } = await import('@/app/auth/callback/route');
    const response = await GET(
      makeRequest('/auth/callback?code=GOOD_CODE&next=/dashboard/organisator'),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('https://preview.test/dashboard/organisator');
  });

  it('signs out any pre-existing session before exchanging the code', async () => {
    exchangeCodeForSessionMock.mockResolvedValue({ error: null });

    const { GET } = await import('@/app/auth/callback/route');
    await GET(makeRequest('/auth/callback?code=GOOD_CODE'));

    expect(signOutMock).toHaveBeenCalled();
    expect(exchangeCodeForSessionMock).toHaveBeenCalledWith('GOOD_CODE');
  });
});
