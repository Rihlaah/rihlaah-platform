import { NextRequest } from 'next/server';

import { beforeAll, describe, expect, it, vi } from 'vitest';

import { privateLinkCookieName, privateLinkHandle } from '@/lib/private-link/link-cookie';
import { COMPLETE_PROFILE_LINK } from '@/lib/private-link/private-link-pages';

import { proxy } from '@/proxy';

// The mailed link is /booking/complete-profile?token=<48 hex characters, or an uuid>. The proxy takes the token out of the
// address before the page renders: into a cookie of its own, with a handle in its place.

const TOKEN = '3b9f1c52-7d24-4e8a-9c61-5a0e2d7f8b13';
const OTHER_TOKEN = '6f1c2a34-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
const DATABASE_TOKEN = '00112233445566778899aabbccddeeff0011223344556677';
const HANDLE = privateLinkHandle(TOKEN);
const PAGE = '/booking/complete-profile';

function open(url: string, method = 'GET') {
  return proxy(new NextRequest(url, { method, headers: { host: new URL(url).host } }));
}

beforeAll(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');
  vi.stubEnv('BOOKING_CUSTOM_DOMAINS', 'product.acme.nl=acme');
});

describe('the mailed complete-profile link', () => {
  it('redirects for now to the same page with a handle instead of the token', async () => {
    const response = await open(`https://app.rihlaah.com${PAGE}?token=${TOKEN}`);

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe(`https://app.rihlaah.com${PAGE}?link=${HANDLE}`);
  });

  it('keeps the token in a session cookie for this page only', async () => {
    const response = await open(`https://app.rihlaah.com${PAGE}?token=${TOKEN}`);
    const cookie = response.cookies.get(privateLinkCookieName(COMPLETE_PROFILE_LINK, HANDLE));

    expect(cookie?.name).toBe('complete_profile_token_d1466c4cfc189151');
    expect(cookie).toMatchObject({
      value: TOKEN,
      httpOnly: true,
      sameSite: 'lax',
      secure: true,
      path: PAGE,
    });
    expect(cookie?.maxAge).toBeUndefined();
    expect(cookie?.expires).toBeUndefined();
  });

  it('sets a cookie that works over plain http on a local host', async () => {
    const response = await open(`http://localhost:3000${PAGE}?token=${TOKEN}`);

    expect(response.headers.get('location')).toBe(`http://localhost:3000${PAGE}?link=${HANDLE}`);
    expect(
      response.cookies.get(privateLinkCookieName(COMPLETE_PROFILE_LINK, HANDLE))?.secure,
    ).toBeFalsy();
  });

  // Card #833: the database makes tokens of 48 hex characters, encode(gen_random_bytes(24), 'hex').
  it('moves a token as the database makes it to the cookie', async () => {
    const databaseHandle = privateLinkHandle(DATABASE_TOKEN);
    const response = await open(`https://app.rihlaah.com${PAGE}?token=${DATABASE_TOKEN}`);

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe(
      `https://app.rihlaah.com${PAGE}?link=${databaseHandle}`,
    );
    expect(
      response.cookies.get(privateLinkCookieName(COMPLETE_PROFILE_LINK, databaseHandle)),
    ).toMatchObject({ value: DATABASE_TOKEN, path: PAGE });
  });

  it('is never stored and never sent on as a referrer', async () => {
    const response = await open(`https://app.rihlaah.com${PAGE}?token=${TOKEN}`);

    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('referrer-policy')).toBe('no-referrer');
  });

  it('gives every link a cookie of its own', async () => {
    const other = await open(`https://app.rihlaah.com${PAGE}?token=${OTHER_TOKEN}`);

    expect(other.cookies.getAll().map((cookie) => cookie.name)).toEqual([
      privateLinkCookieName(COMPLETE_PROFILE_LINK, privateLinkHandle(OTHER_TOKEN)),
    ]);
    expect(privateLinkHandle(OTHER_TOKEN)).not.toBe(HANDLE);
  });

  it('keeps the other query parameters and replaces an older handle', async () => {
    const response = await open(
      `https://app.rihlaah.com${PAGE}?utm_source=mail&link=0000000000000000&token=${TOKEN}`,
    );
    const location = new URL(response.headers.get('location')!);

    expect(location.searchParams.get('utm_source')).toBe('mail');
    expect(location.searchParams.getAll('link')).toEqual([HANDLE]);
    expect(location.searchParams.has('token')).toBe(false);
  });

  it('works with a trailing slash', async () => {
    const response = await open(`https://app.rihlaah.com${PAGE}/?token=${TOKEN}`);

    expect(response.headers.get('location')).toBe(`https://app.rihlaah.com${PAGE}?link=${HANDLE}`);
  });

  it.each(['book.rihlaah.com', 'product.acme.nl'])('stays on the booking host %s', async (host) => {
    const response = await open(`https://${host}${PAGE}?token=${TOKEN}`);

    expect(response.headers.get('location')).toBe(`https://${host}${PAGE}?link=${HANDLE}`);
  });

  it('drops the port of the server when the host of the visitor has none', async () => {
    const response = await proxy(
      new NextRequest(`https://localhost:3000${PAGE}?token=${TOKEN}`, {
        headers: { host: 'app.rihlaah.com' },
      }),
    );

    expect(response.headers.get('location')).toBe(`https://app.rihlaah.com${PAGE}?link=${HANDLE}`);
  });

  it('answers a HEAD request of a link checker the same way', async () => {
    const response = await open(`https://app.rihlaah.com${PAGE}?token=${TOKEN}`, 'HEAD');

    expect(response.status).toBe(307);
  });
});

describe('the mailed passport update link', () => {
  const PASSPORT_PAGE = '/pelgrim/update-passport';
  const PASSPORT_TOKEN = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718';
  const PASSPORT_HANDLE = privateLinkHandle(PASSPORT_TOKEN);

  it.each([PASSPORT_PAGE, `${PASSPORT_PAGE}/`])(
    'moves the token of %s to a cookie of that page',
    async (path) => {
      const response = await open(`https://app.rihlaah.com${path}?token=${PASSPORT_TOKEN}`);

      expect(response.status).toBe(307);
      expect(response.headers.get('location')).toBe(
        `https://app.rihlaah.com${PASSPORT_PAGE}?link=${PASSPORT_HANDLE}`,
      );
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(response.headers.get('referrer-policy')).toBe('no-referrer');
      expect(response.cookies.getAll()).toEqual([
        expect.objectContaining({
          name: `passport_update_token_${PASSPORT_HANDLE}`,
          value: PASSPORT_TOKEN,
          httpOnly: true,
          sameSite: 'lax',
          secure: true,
          path: PASSPORT_PAGE,
        }),
      ]);
    },
  );

  it.each([
    ['a uuid, the token of the other page', TOKEN],
    ['a token of another length', PASSPORT_TOKEN.slice(1)],
    ['a token in capitals', PASSPORT_TOKEN.toUpperCase()],
  ])('does not redirect for %s', async (_case, token) => {
    const response = await open(`https://app.rihlaah.com${PASSPORT_PAGE}?token=${token}`);

    expect(response.headers.get('location')).toBeNull();
    expect(response.cookies.getAll()).toEqual([]);
  });
});

describe('no redirect', () => {
  it.each([
    ['without a token', `${PAGE}`],
    ['for a token of another shape', `${PAGE}?token=abc`],
    ['for a token of another length', `${PAGE}?token=${DATABASE_TOKEN.slice(1)}`],
    ['for a token in capitals', `${PAGE}?token=${DATABASE_TOKEN.toUpperCase()}`],
    ['for the address it redirected to', `${PAGE}?link=${HANDLE}`],
    ['for another page', `/booking/success?token=${TOKEN}`],
    ['for a page below it', `${PAGE}/other?token=${TOKEN}`],
  ])('%s', async (_case, path) => {
    const response = await open(`https://app.rihlaah.com${path}`);

    expect(response.headers.get('location')).toBeNull();
    expect(response.cookies.getAll()).toEqual([]);
  });

  it('for a POST', async () => {
    const response = await open(`https://app.rihlaah.com${PAGE}?token=${TOKEN}`, 'POST');

    expect(response.headers.get('location')).toBeNull();
  });
});
