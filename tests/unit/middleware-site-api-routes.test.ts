import { NextRequest } from 'next/server';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { proxy as middleware } from '@/proxy';

// ── /api/sites/* is server-to-server and authorised by the site key only ────
// Card #756: a client website's server calls the site API with a secret site
// key and no session cookie. The proxy must let it through on the app host
// and on booking hosts; the route's own key check is the only gate.

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test-project.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';

const SITE_PATHS = [
  '/api/sites/v1/config',
  '/api/sites/v1/trips',
  '/api/sites/v1/messages',
  '/api/sites/v1/complete-profile/open',
  '/api/sites/v1/passport-update/open',
  '/api/sites/v1/passport-update/submit',
  '/api/sites/v1/bookings/0f8fad5b-d9cb-469f-a165-70867728950e/checkout',
];

interface RequestInit {
  method?: string;
  headers?: Record<string, string>;
}

function requestOn(host: string, path: string, init: RequestInit = {}) {
  const headers = { host, authorization: 'Bearer rsk_x', ...init.headers };
  return new NextRequest(`https://${host}${path}`, { method: init.method ?? 'GET', headers });
}

function expectPassedThrough(response: Response) {
  expect(response.headers.get('x-middleware-next')).toBe('1');
  expect(response.headers.get('location')).toBeNull();
  expect(response.status).not.toBe(401);
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('middleware — /api/sites/* reaches its route without a session', () => {
  it.each(SITE_PATHS)('serves %s on the app host', async (path) => {
    expectPassedThrough(await middleware(requestOn('app.rihlaah.com', path)));
  });

  it.each(SITE_PATHS)('serves %s on the shared booking host', async (path) => {
    expectPassedThrough(await middleware(requestOn('book.rihlaah.com', path)));
  });

  it('serves a POST on a custom booking domain', async () => {
    vi.stubEnv('BOOKING_CUSTOM_DOMAINS', 'product.demotravel.nl=umrah-travel');
    const response = await middleware(
      requestOn('product.demotravel.nl', '/api/sites/v1/bookings', { method: 'POST' }),
    );

    expectPassedThrough(response);
  });

  it('is not refused as cross-site when a session cookie happens to be present', async () => {
    const response = await middleware(
      requestOn('app.rihlaah.com', '/api/sites/v1/events', {
        method: 'POST',
        headers: {
          cookie: 'sb-test-project-auth-token=base64-session',
          origin: 'https://evil.example',
          'sec-fetch-site': 'cross-site',
        },
      }),
    );

    expect(response.status).not.toBe(403);
  });

  it('does not open a look-alike path without the slash boundary', async () => {
    const response = await middleware(requestOn('app.rihlaah.com', '/api/sitesettings'));

    expect(response.status).toBe(401);
  });
});
