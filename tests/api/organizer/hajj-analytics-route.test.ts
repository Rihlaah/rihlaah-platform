import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  OrganizerAuthError,
  OrganizerForbiddenError,
  OrganizerNotFoundError,
} from '@/lib/services/organizer/organizer-service-errors';

// Card #687: the organiser Hajj analytics API. The period is checked before anything is read, a
// caller who may not see the season gets a plain 404, and a failure never leaks its message.

const mocks = vi.hoisted(() => ({ getHajjAnalytics: vi.fn() }));

vi.mock('@/lib/services/hajj-analytics-dashboard/hajj-analytics-service', () => mocks);

const { GET } = await import('@/app/api/organizer/hajj/analytics/route');

function request(query = ''): NextRequest {
  return new NextRequest(`https://platform.test/api/organizer/hajj/analytics${query}`, {
    headers: { authorization: 'Bearer token', 'x-organization-id': 'org-1' },
  });
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('GET /api/organizer/hajj/analytics', () => {
  it('passes the season and the period to the service, uncached', async () => {
    mocks.getHajjAnalytics.mockResolvedValue({ kpis: {} });

    const response = await GET(
      request('?season=hadj-mei-2027&from=2026-12-01T00:00:00Z&to=2026-12-08T00:00:00Z'),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(mocks.getHajjAnalytics).toHaveBeenCalledWith({
      authHeader: 'Bearer token',
      organizationId: 'org-1',
      seasonSlug: 'hadj-mei-2027',
      from: new Date('2026-12-01T00:00:00Z'),
      to: new Date('2026-12-08T00:00:00Z'),
    });
  });

  it('leaves the bounds to the service when none are sent (the whole season)', async () => {
    mocks.getHajjAnalytics.mockResolvedValue({});

    await GET(request());

    expect(mocks.getHajjAnalytics).toHaveBeenCalledWith(
      expect.objectContaining({ seasonSlug: null, from: null, to: null }),
    );
  });

  it.each([
    ['a date that is none', '?from=gisteren&to=2026-12-08T00:00:00Z'],
    ['an end before the start', '?from=2026-12-08T00:00:00Z&to=2026-12-01T00:00:00Z'],
    ['more than 800 days', '?from=2020-01-01T00:00:00Z&to=2026-12-01T00:00:00Z'],
  ])('answers 400 for %s, without reading anything', async (_name, query) => {
    const response = await GET(request(query));

    expect(response.status).toBe(400);
    expect(mocks.getHajjAnalytics).not.toHaveBeenCalled();
  });

  it('answers 404 when the season is not the caller’s or the module is off', async () => {
    mocks.getHajjAnalytics.mockRejectedValue(new OrganizerNotFoundError('x'));

    const response = await GET(request('?season=vreemd'));

    expect(response.status).toBe(404);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('answers 401 without a session and 403 for a forbidden account', async () => {
    mocks.getHajjAnalytics.mockRejectedValueOnce(new OrganizerAuthError('x'));
    expect((await GET(request())).status).toBe(401);

    mocks.getHajjAnalytics.mockRejectedValueOnce(new OrganizerForbiddenError('x'));
    expect((await GET(request())).status).toBe(403);
  });

  it('hides the message of an unexpected failure', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.getHajjAnalytics.mockRejectedValue(new Error('relation secret_table'));

    const response = await GET(request());

    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toContain('secret_table');
  });
});
