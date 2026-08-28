import { NextRequest } from 'next/server';

import { describe, expect, it } from 'vitest';

function makeRequest(searchParams: string, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest(`https://preview.test/api/organizer/statistieken?${searchParams}`, {
    headers,
  });
}

describe('TC-ANALYTICS-05: GET /api/organizer/statistieken unauthorized', () => {
  it('returns 401 when no Authorization header is present', async () => {
    const { GET } = await import('@/app/api/organizer/statistieken/route');

    const res = await GET(makeRequest('start_date=2026-01-01&end_date=2026-12-31'));

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('No authorization token found');
  });

  it('returns 400 before authenticating when the date range is missing', async () => {
    const { GET } = await import('@/app/api/organizer/statistieken/route');

    const res = await GET(makeRequest(''));

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('start_date and end_date are required');
  });
});
