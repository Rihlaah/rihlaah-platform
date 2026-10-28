import { NextRequest } from 'next/server';

import { describe, expect, it } from 'vitest';

import { proxy as middleware } from '@/proxy';

// ── /api/health/* must stay reachable unauthenticated (card #156) ───────────
// External uptime monitors poll these endpoints without a session cookie.
// PUBLIC_PATHS in src/middleware.ts allows '/api/health' as a prefix match,
// so /api/health/booking, /organizer and /admin all inherit it — this guards
// against that prefix match silently regressing.

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test-project.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';

function requestFor(path: string): NextRequest {
  return new NextRequest(`https://app.rihlaah.com${path}`, {
    headers: { host: 'app.rihlaah.com' },
  });
}

describe('middleware — /api/health/* is public', () => {
  it.each(['/api/health', '/api/health/booking', '/api/health/organizer', '/api/health/admin'])(
    'serves %s without redirecting to /login',
    async (path) => {
      const response = await middleware(requestFor(path));

      expect(response.headers.get('x-middleware-next')).toBe('1');
      expect(response.headers.get('location')).toBeNull();
      expect(response.status).not.toBe(401);
    },
  );
});
