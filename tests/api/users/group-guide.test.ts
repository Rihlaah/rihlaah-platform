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

const getGroupGuideForUserMock = vi.fn();
vi.mock('@/lib/services/user/user-guide-service', async (importActual) => {
  const actual = await importActual<Record<string, unknown>>();
  return {
    ...actual,
    getGroupGuideForUser: (...args: unknown[]) => getGroupGuideForUserMock(...args),
  };
});

let ipCounter = 0;

function makeRequest(): NextRequest {
  ipCounter += 1;
  return new NextRequest('https://preview.test/api/users/user-1/group-guide', {
    method: 'GET',
    headers: { 'x-forwarded-for': `10.3.0.${ipCounter}` },
  });
}

function makeParams(id: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id }) };
}

beforeEach(() => {
  targetUserRow = null;
  assertOrgMembershipMock.mockReset();
  getGroupGuideForUserMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('GET /api/users/[id]/group-guide', () => {
  it('returns 404 when the target user does not exist', async () => {
    targetUserRow = null;

    const { GET } = await import('@/app/api/users/[id]/group-guide/route');
    const res = await GET(makeRequest(), makeParams('user-1'));

    expect(res.status).toBe(404);
    expect(assertOrgMembershipMock).not.toHaveBeenCalled();
    expect(getGroupGuideForUserMock).not.toHaveBeenCalled();
  });

  it('returns 403 for a cross-tenant caller and never returns group data', async () => {
    targetUserRow = { organization_id: 'org-victim' };
    const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
    assertOrgMembershipMock.mockRejectedValue(new OrgAccessError('Forbidden', 403));

    const { GET } = await import('@/app/api/users/[id]/group-guide/route');
    const res = await GET(makeRequest(), makeParams('user-1'));

    expect(res.status).toBe(403);
    expect(getGroupGuideForUserMock).not.toHaveBeenCalled();
  });

  it('returns the group/guide for a same-org caller', async () => {
    targetUserRow = { organization_id: 'org-a' };
    assertOrgMembershipMock.mockResolvedValue({ organizationId: 'org-a' });
    getGroupGuideForUserMock.mockResolvedValue({ groupName: 'Groep 1', guideName: 'Ali' });

    const { GET } = await import('@/app/api/users/[id]/group-guide/route');
    const res = await GET(makeRequest(), makeParams('user-1'));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ groupName: 'Groep 1', guideName: 'Ali' });
  });
});
