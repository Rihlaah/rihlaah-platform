import { NextRequest } from 'next/server';

import { describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/cron/daily-checks/route';

// Set before the static import above runs. The route pulls in the whole mail and language
// graph; a dynamic import in the first test paid all of it against the 5 s timeout on a busy
// runner.
vi.hoisted(() => {
  process.env.CRON_SECRET = process.env.CRON_SECRET || 'unit-cron-secret';
});

function makeRequest(headers: Record<string, string> = {}): NextRequest {
  return new NextRequest('https://preview.test/api/cron/daily-checks', { headers });
}

describe('TC-EDGE-06: GET /api/cron/daily-checks auth guard', () => {
  it('returns 401 without an Authorization header', async () => {
    const res = await GET(makeRequest());

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('Unauthorized');
  });

  it('returns 401 with an incorrect bearer token', async () => {
    const res = await GET(makeRequest({ authorization: 'Bearer wrong-cron-secret' }));

    expect(res.status).toBe(401);
  });
});
