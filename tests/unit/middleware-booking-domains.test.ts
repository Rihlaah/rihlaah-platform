import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { proxy } from '@/proxy';

// Card #807: the proxy treats a host of the database like one of the environment.

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    rpc: () => ({
      abortSignal: async () => ({
        data: [{ host: 'boeken.acme.nl', organization_slug: 'acme' }],
        error: null,
        status: 200,
      }),
    }),
  }),
}));

function requestFor(url: string) {
  return new NextRequest(url, { headers: { host: new URL(url).host } });
}

beforeEach(() => {
  vi.stubEnv('BOOKING_CUSTOM_DOMAINS', 'product.env.nl=env-org');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('proxy and booking domains', () => {
  it('serves the booking flow on a host only the database knows', async () => {
    const response = await proxy(requestFor('https://boeken.acme.nl/umrah-2027'));

    expect(response.headers.get('x-middleware-rewrite')).toBe(
      'https://boeken.acme.nl/book/acme/umrah-2027',
    );
  });

  it('gives an API call of such a host its page context', async () => {
    const request = new NextRequest('https://boeken.acme.nl/api/booking/create', {
      headers: { host: 'boeken.acme.nl', referer: 'https://boeken.acme.nl/umrah-2027' },
    });

    const response = await proxy(request);

    expect(response.headers.get('x-middleware-request-x-rihlaah-public-page')).toContain('acme');
  });

  it('still serves a host of the environment', async () => {
    const response = await proxy(requestFor('https://product.env.nl/umrah-2027'));

    expect(response.headers.get('x-middleware-rewrite')).toBe(
      'https://product.env.nl/book/env-org/umrah-2027',
    );
  });

  it('does not treat an unknown host as a booking host', async () => {
    const response = await proxy(requestFor('https://boeken.evil.nl/umrah-2027'));

    expect(response.headers.get('x-middleware-rewrite')).toBeNull();
  });
});
