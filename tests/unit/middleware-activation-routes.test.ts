import { NextRequest } from 'next/server';

import { describe, expect, it } from 'vitest';

import { proxy as middleware } from '@/proxy';

// Card #618: /activeren is opened from a mail without a session, and iOS and
// Android fetch the app-link files anonymously; a redirect to /login breaks
// both (Apple and Google refuse a redirected association file).

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test-project.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';

function requestFor(path: string): NextRequest {
  return new NextRequest(`https://app.rihlaah.com${path}`, {
    headers: { host: 'app.rihlaah.com' },
  });
}

describe('middleware — activation routes are public', () => {
  it.each([
    '/activeren',
    '/activeren?token=abc',
    '/e-mail-bevestigen?token=abc',
    '/e-mail-herstellen?token=abc',
    '/.well-known/apple-app-site-association',
    '/.well-known/assetlinks.json',
  ])('serves %s without redirecting to /login', async (path) => {
    const response = await middleware(requestFor(path));

    expect(response.headers.get('x-middleware-next')).toBe('1');
    expect(response.headers.get('location')).toBeNull();
  });
});
