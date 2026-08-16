import { NextRequest } from 'next/server';

import { describe, expect, it } from 'vitest';

process.env.CRON_SECRET = process.env.CRON_SECRET || 'unit-cron-secret';

function makeRequest(headers: Record<string, string> = {}): NextRequest {
  return new NextRequest('https://preview.test/api/cron/daily-checks', { headers });
}

describe('TC-EDGE-06: GET /api/cron/daily-checks auth guard', () => {
  it('returns 401 without an Authorization header', async () => {
    const { GET } = await import('@/app/api/cron/daily-checks/route');

    const res = await GET(makeRequest());

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('Unauthorized');
  });

  it('returns 401 with an incorrect bearer token', async () => {
    const { GET } = await import('@/app/api/cron/daily-checks/route');

    const res = await GET(makeRequest({ authorization: 'Bearer wrong-cron-secret' }));

    expect(res.status).toBe(401);
  });
});
