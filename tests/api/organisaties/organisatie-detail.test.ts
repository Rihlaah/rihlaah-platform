import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const assertOrgMembershipMock = vi.fn();
vi.mock('@/lib/services/trip/trip-auth-guard', async (importActual) => {
  const actual = await importActual<Record<string, unknown>>();
  return {
    ...actual,
    assertOrgMembership: (...args: unknown[]) => assertOrgMembershipMock(...args),
  };
});

const getOrganizationByIdMock = vi.fn();
vi.mock('@/lib/services/organization/organization-manage-service', async (importActual) => {
  const actual = await importActual<Record<string, unknown>>();
  return {
    ...actual,
    getOrganizationById: (...args: unknown[]) => getOrganizationByIdMock(...args),
  };
});

let ipCounter = 0;

function makeRequest(): NextRequest {
  ipCounter += 1;
  return new NextRequest('https://preview.test/api/organisaties/org-a', {
    method: 'GET',
    headers: { 'x-forwarded-for': `10.5.0.${ipCounter}` },
  });
}

function makeParams(id: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id }) };
}

beforeEach(() => {
  assertOrgMembershipMock.mockReset();
  getOrganizationByIdMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('GET /api/organisaties/[id]', () => {
  it('returns 403 for a caller who is not a member of the organization', async () => {
    const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
    assertOrgMembershipMock.mockRejectedValue(new OrgAccessError('Forbidden', 403));

    const { GET } = await import('@/app/api/organisaties/[id]/route');
    const res = await GET(makeRequest(), makeParams('org-a'));

    expect(res.status).toBe(403);
    expect(assertOrgMembershipMock).toHaveBeenCalledWith('org-a');
    expect(getOrganizationByIdMock).not.toHaveBeenCalled();
  });

  it('returns 401 when there is no session', async () => {
    const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
    assertOrgMembershipMock.mockRejectedValue(new OrgAccessError('Unauthorized', 401));

    const { GET } = await import('@/app/api/organisaties/[id]/route');
    const res = await GET(makeRequest(), makeParams('org-a'));

    expect(res.status).toBe(401);
  });

  it('returns the company name for a member of the organization', async () => {
    assertOrgMembershipMock.mockResolvedValue({ organizationId: 'org-a' });
    getOrganizationByIdMock.mockResolvedValue({ id: 'org-a', company_name: 'Reizen BV' });

    const { GET } = await import('@/app/api/organisaties/[id]/route');
    const res = await GET(makeRequest(), makeParams('org-a'));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ id: 'org-a', company_name: 'Reizen BV' });
  });
});
