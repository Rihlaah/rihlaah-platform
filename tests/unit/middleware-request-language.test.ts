import { NextRequest } from 'next/server';

import { describe, expect, it, vi } from 'vitest';

// Card #703: the texts the proxy answers itself follow the language of the
// request; a request without a language signal keeps the Dutch text.

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test-project.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';

const userLookup = vi.hoisted(() => ({ user: null as unknown, error: null as unknown }));

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: null } }),
      getUser: async () => ({ data: { user: userLookup.user }, error: userLookup.error }),
      signOut: async () => ({ error: null }),
    },
  }),
}));

const { proxy } = await import('@/proxy');

const APP = 'https://app.rihlaah.com';

function apiRequest(headers: Record<string, string>, method = 'GET') {
  return new NextRequest(`${APP}/api/trips`, {
    method,
    headers: { host: 'app.rihlaah.com', ...headers },
  });
}

async function answer(headers: Record<string, string>) {
  userLookup.user = null;
  userLookup.error = null;
  const response = await proxy(apiRequest(headers));
  return { status: response.status, body: await response.json() };
}

describe('proxy: session expired', () => {
  it('answers Dutch without a language signal', async () => {
    const { status, body } = await answer({});

    expect(status).toBe(401);
    expect(body.code).toBe('SESSION_EXPIRED');
    expect(body.error).toBe('Je sessie is verlopen. Log opnieuw in om verder te gaan.');
  });

  it('answers English for Accept-Language: en', async () => {
    const { body } = await answer({ 'accept-language': 'en' });

    expect(body.error).toBe('Your session has expired. Sign in again to continue.');
  });

  it('answers Arabic for x-app-locale: ar', async () => {
    const { body } = await answer({ 'x-app-locale': 'ar' });

    expect(body.code).toBe('SESSION_EXPIRED');
    expect(body.error).not.toContain('sessie');
    expect(body.error).toMatch(/[؀-ۿ]/);
  });
});

describe('proxy: server unreachable page', () => {
  async function unreachablePage(headers: Record<string, string>) {
    userLookup.user = null;
    userLookup.error = { name: 'AuthRetryableFetchError', message: 'fetch failed', status: 0 };
    const response = await proxy(
      new NextRequest(`${APP}/dashboard/organisator`, {
        headers: { host: 'app.rihlaah.com', ...headers },
      }),
    );
    return { status: response.status, html: await response.text() };
  }

  it('keeps the Dutch page byte for byte without a language signal', async () => {
    const { status, html } = await unreachablePage({});

    expect(status).toBe(503);
    expect(html).toContain('<html lang="nl">');
    expect(html).toContain('<title>Server niet bereikbaar</title>');
    expect(html).toContain('Opnieuw proberen</a>');
  });

  it('shows an English page and an Arabic right-to-left page', async () => {
    const english = await unreachablePage({ 'accept-language': 'en' });
    const arabic = await unreachablePage({ 'x-app-locale': 'ar' });

    expect(english.html).toContain('<html lang="en">');
    expect(english.html).toContain('Try again</a>');
    expect(arabic.html).toContain('<html lang="ar" dir="rtl">');
    expect(arabic.html).toContain('حاول مرة أخرى</a>');
  });
});
