import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #703: the request locale read from the real request: the
// rihlaah_locale cookie, then Accept-Language, then the organisation default
// for a signed-out visitor; a custom template is always Dutch.

const request = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  headers: new Headers(),
  facts: vi.fn(),
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) =>
      request.cookies.has(name) ? { name, value: request.cookies.get(name) } : undefined,
    getAll: () => [...request.cookies].map(([name, value]) => ({ name, value })),
  }),
  headers: async () => request.headers,
}));
vi.mock('@/lib/i18n/server/public-page-locale', () => ({
  readPublicPageLocaleFacts: request.facts,
}));

const { resolveRequestAppLocale } = await import('@/lib/i18n/server/request-app-locale');

beforeEach(() => {
  request.cookies.clear();
  request.headers = new Headers();
  request.facts.mockResolvedValue({ forceDutch: false, organizationDefault: null });
});

describe('resolveRequestAppLocale', () => {
  it('uses the cookie before the browser language', async () => {
    request.cookies.set('rihlaah_locale', 'ar');
    request.headers.set('accept-language', 'nl-NL,nl;q=0.9');
    expect(await resolveRequestAppLocale()).toBe('ar');
  });

  it('uses the browser language without a cookie', async () => {
    request.headers.set('accept-language', 'nl-BE,nl;q=0.9,en;q=0.8');
    expect(await resolveRequestAppLocale()).toBe('nl');
  });

  it('reads x-app-locale from the mobile app before Accept-Language', async () => {
    request.headers.set('x-app-locale', 'ar');
    request.headers.set('accept-language', 'nl-NL');
    expect(await resolveRequestAppLocale()).toBe('ar');
  });

  it('answers a request without any language signal in Dutch', async () => {
    expect(await resolveRequestAppLocale()).toBe('nl');
  });

  it('gives English to an unsupported Accept-Language', async () => {
    request.headers.set('accept-language', 'de-AT');
    expect(await resolveRequestAppLocale()).toBe('en');
  });

  it('passes the public page context header on to the facts lookup', async () => {
    request.headers.set('x-rihlaah-public-page', '{"kind":"booking-page"}');
    await resolveRequestAppLocale();
    expect(request.facts).toHaveBeenCalledWith('{"kind":"booking-page"}');
  });

  it('uses the organisation default only for a signed-out visitor', async () => {
    request.headers.set('accept-language', 'de-AT');
    request.facts.mockResolvedValue({ forceDutch: false, organizationDefault: 'ar' });
    expect(await resolveRequestAppLocale()).toBe('ar');

    request.cookies.set('sb-project-auth-token', 'session');
    expect(await resolveRequestAppLocale()).toBe('en');
  });

  it('is Dutch on a custom template whatever the cookie says', async () => {
    request.cookies.set('rihlaah_locale', 'ar');
    request.facts.mockResolvedValue({ forceDutch: true, organizationDefault: 'en' });
    expect(await resolveRequestAppLocale()).toBe('nl');
  });
});
