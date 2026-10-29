import { NextRequest } from 'next/server';

import { describe, expect, it, vi } from 'vitest';

// Cards #454 / #509: a Mollie or Stripe redirect without a session lands on
// the login (and continues to Mijn organisatie afterwards) instead of raw JSON.

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test-project.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: { getUser: async () => ({ data: { user: null } }) },
  }),
}));

const { proxy: middleware } = await import('@/proxy');

function requestFor(path: string, method = 'GET'): NextRequest {
  return new NextRequest(`https://app.rihlaah.com${path}`, {
    method,
    headers: { host: 'app.rihlaah.com' },
  });
}

describe('middleware: provider callbacks without a session', () => {
  it('redirects the Mollie callback to the login and drops the provider code', async () => {
    const response = await middleware(
      requestFor('/api/organizer/mollie-connect/callback?code=secret&state=s1'),
    );

    const location = new URL(response.headers.get('location') ?? '');
    expect(location.pathname).toBe('/login');
    expect(location.searchParams.get('next')).toBe(
      '/dashboard/organisator/mijn-organisatie?mollie=error&reason=user',
    );
    expect(location.search).not.toContain('secret');
  });

  it('keeps answering JSON 401 for other unauthenticated API calls', async () => {
    const response = await middleware(requestFor('/api/organizer/mollie-connect/status'));

    expect(response.status).toBe(401);
  });

  it('keeps answering JSON 401 for the Stripe authorize POST', async () => {
    const response = await middleware(
      requestFor('/api/organizer/stripe-connect/authorize', 'POST'),
    );

    expect(response.status).toBe(401);
  });
});
