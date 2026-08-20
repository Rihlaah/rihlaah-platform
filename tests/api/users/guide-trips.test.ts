import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let targetUserRow: { organization_id: string } | null = null;

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: targetUserRow, error: null }),
        }),
      }),
    }),
  }),
}));

const assertOrgMembershipMock = vi.fn();
vi.mock('@/lib/services/trip/trip-auth-guard', async (importActual) => {
  const actual = await importActual<Record<string, unknown>>();
  return {
    ...actual,
    assertOrgMembership: (...args: unknown[]) => assertOrgMembershipMock(...args),
  };
});

const getGuideTripsForUserMock = vi.fn();
vi.mock('@/lib/services/user/user-guide-service', async (importActual) => {
  const actual = await importActual<Record<string, unknown>>();
  return {
    ...actual,
    getGuideTripsForUser: (...args: unknown[]) => getGuideTripsForUserMock(...args),
  };
});

let ipCounter = 0;

function makeRequest(): NextRequest {
  ipCounter += 1;
  return new NextRequest('https://preview.test/api/users/user-1/guide-trips', {
    method: 'GET',
    headers: { 'x-forwarded-for': `10.3.1.${ipCounter}` },
  });
}

function makeParams(id: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id }) };
}

beforeEach(() => {
  targetUserRow = null;
  assertOrgMembershipMock.mockReset();
  getGuideTripsForUserMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('GET /api/users/[id]/guide-trips', () => {
  it('returns 404 when the target user does not exist', async () => {
    targetUserRow = null;

    const { GET } = await import('@/app/api/users/[id]/guide-trips/route');
    const res = await GET(makeRequest(), makeParams('user-1'));

    expect(res.status).toBe(404);
    expect(assertOrgMembershipMock).not.toHaveBeenCalled();
    expect(getGuideTripsForUserMock).not.toHaveBeenCalled();
  });

  it('returns 403 for a cross-tenant caller and never returns trip data', async () => {
    targetUserRow = { organization_id: 'org-victim' };
    const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
    assertOrgMembershipMock.mockRejectedValue(new OrgAccessError('Forbidden', 403));

    const { GET } = await import('@/app/api/users/[id]/guide-trips/route');
    const res = await GET(makeRequest(), makeParams('user-1'));

    expect(res.status).toBe(403);
    expect(getGuideTripsForUserMock).not.toHaveBeenCalled();
  });

  it('returns the trips for a same-org caller', async () => {
    targetUserRow = { organization_id: 'org-a' };
    assertOrgMembershipMock.mockResolvedValue({ organizationId: 'org-a' });
    getGuideTripsForUserMock.mockResolvedValue(['Reis naar Mekka']);

    const { GET } = await import('@/app/api/users/[id]/guide-trips/route');
    const res = await GET(makeRequest(), makeParams('user-1'));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ trips: ['Reis naar Mekka'] });
  });
});
