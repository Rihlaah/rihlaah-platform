import { type NextFetchEvent, NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { proxy } from '@/proxy';

// Card #807: an instance that never read the booking domains cannot tell a client's domain from
// a stranger's. It must not answer such a host with the Rihlaah app.

const rpc = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ rpc: () => ({ abortSignal: rpc }) }),
}));

const waitUntil = vi.fn();
const EVENT = { waitUntil } as unknown as NextFetchEvent;

function requestFor(host: string, path = '/login') {
  return proxy(new NextRequest(`https://preview.test${path}`, { headers: { host } }), EVENT);
}

beforeEach(() => {
  rpc.mockResolvedValue({ data: null, error: { code: '57014' }, status: 500 });
  vi.stubEnv('BOOKING_CUSTOM_DOMAINS', 'product.env.nl=env-org');
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://platform.example.org');
  vi.stubEnv('NEXT_PUBLIC_APP_URL', '');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('proxy without a booking domain list', () => {
  it.each(['boeken.acme.nl', 'boeken.acme.nl:443', 'evil.example.com'])(
    'answers 503 on %s, not the app',
    async (host) => {
      const response = await requestFor(host);

      expect(response.status).toBe(503);
      expect(response.headers.get('retry-after')).toBe('5');
      expect(response.headers.get('location')).toBeNull();
      expect(await response.text()).toBe('Service temporarily unavailable');
    },
  );

  it.each([
    'app.rihlaah.com',
    'test.app.rihlaah.com',
    'staging.app.rihlaah.com',
    'rihlaah.com',
    'book.rihlaah.com',
    'staging.book.rihlaah.com',
    'book.localhost:3000',
    'localhost:3000',
    '127.0.0.1:3000',
    '192.168.1.20:3000',
    '10.0.2.2:3000',
    '[::1]:3000',
    'host.docker.internal:3000',
    'rihlaah-platform-git-develop-rihlaah.vercel.app',
    'platform.example.org',
    'product.env.nl',
  ])('keeps working on %s', async (host) => {
    const response = await requestFor(host);

    expect(response.status).not.toBe(503);
  });

  it.each(['evilrihlaah.com', 'rihlaah.com.evil.nl', 'x.vercel.app.evil.nl'])(
    'does not take %s for one of our hosts',
    async (host) => {
      expect((await requestFor(host)).status).toBe(503);
    },
  );

  it('keeps the read alive through the proxy event', async () => {
    vi.useFakeTimers();
    vi.advanceTimersByTime(60_000);

    await requestFor('app.rihlaah.com');

    expect(waitUntil).toHaveBeenCalledWith(expect.any(Promise));
    vi.useRealTimers();
  });
});
