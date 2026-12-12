import { NextRequest } from 'next/server';

import { describe, expect, it } from 'vitest';

import { proxy as middleware } from '@/proxy';

// Card #667: /ingest/* is the same-origin PostHog proxy. The middleware lets
// it through without a session check or a CSP, minus the session cookies.

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test-project.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';

function ingestRequest(host: string, path = '/ingest/e'): NextRequest {
  return new NextRequest(`https://${host}${path}`, {
    method: 'POST',
    headers: { host, cookie: 'sb-test-project-auth-token=secret' },
  });
}

describe('middleware — /ingest PostHog proxy', () => {
  it('passes the request on without a redirect, a CSP or the cookies', async () => {
    const response = await middleware(ingestRequest('app.rihlaah.com'));

    expect(response.headers.get('x-middleware-next')).toBe('1');
    expect(response.headers.get('location')).toBeNull();
    expect(response.headers.get('content-security-policy')).toBeNull();
    const forwarded = response.headers.get('x-middleware-override-headers') ?? '';
    expect(forwarded.split(',')).not.toContain('cookie');
  });

  it('never forwards to PostHog from a booking host', async () => {
    const response = await middleware(ingestRequest('book.rihlaah.com'));

    // Routed like any other booking path: rewritten into the booking flow.
    expect(response.headers.get('x-middleware-next')).toBeNull();
    const rewrite = response.headers.get('x-middleware-rewrite') ?? '';
    expect(new URL(rewrite).pathname.startsWith('/ingest')).toBe(false);
  });
});
