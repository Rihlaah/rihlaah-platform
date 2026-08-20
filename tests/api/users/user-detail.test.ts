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

const updateUserMock = vi.fn();
const deleteUserMock = vi.fn();
vi.mock('@/lib/services/user/user-manage-service', async (importActual) => {
  const actual = await importActual<Record<string, unknown>>();
  return {
    ...actual,
    updateUser: (...args: unknown[]) => updateUserMock(...args),
    deleteUser: (...args: unknown[]) => deleteUserMock(...args),
  };
});

let ipCounter = 0;

function makePatchRequest(body: unknown): NextRequest {
  ipCounter += 1;
  return new NextRequest('https://preview.test/api/users/user-1', {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.2.0.${ipCounter}` },
    body: JSON.stringify(body),
  });
}

function makeDeleteRequest(): NextRequest {
  ipCounter += 1;
  return new NextRequest('https://preview.test/api/users/user-1', {
    method: 'DELETE',
    headers: { 'x-forwarded-for': `10.2.1.${ipCounter}` },
  });
}

function makeParams(id: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id }) };
}

beforeEach(() => {
  targetUserRow = null;
  assertOrgMembershipMock.mockReset();
  updateUserMock.mockReset();
  deleteUserMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('PATCH /api/users/[id]', () => {
  it('returns 404 when the target user does not exist', async () => {
    targetUserRow = null;

    const { PATCH } = await import('@/app/api/users/[id]/route');
    const res = await PATCH(makePatchRequest({ first_name: 'Jan' }), makeParams('user-1'));

    expect(res.status).toBe(404);
    expect(assertOrgMembershipMock).not.toHaveBeenCalled();
    expect(updateUserMock).not.toHaveBeenCalled();
  });

  it('returns 403 for a cross-tenant caller and never calls updateUser', async () => {
    targetUserRow = { organization_id: 'org-victim' };
    const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
    assertOrgMembershipMock.mockRejectedValue(new OrgAccessError('Forbidden', 403));

    const { PATCH } = await import('@/app/api/users/[id]/route');
    const res = await PATCH(makePatchRequest({ first_name: 'Jan' }), makeParams('user-1'));

    expect(res.status).toBe(403);
    expect(assertOrgMembershipMock).toHaveBeenCalledWith('org-victim');
    expect(updateUserMock).not.toHaveBeenCalled();
  });

  it('updates the user for a same-org caller', async () => {
    targetUserRow = { organization_id: 'org-a' };
    assertOrgMembershipMock.mockResolvedValue({ organizationId: 'org-a' });
    updateUserMock.mockResolvedValue({ user: { id: 'user-1', first_name: 'Jan' } });

    const { PATCH } = await import('@/app/api/users/[id]/route');
    const res = await PATCH(makePatchRequest({ first_name: 'Jan' }), makeParams('user-1'));

    expect(res.status).toBe(200);
    expect(updateUserMock).toHaveBeenCalledWith('user-1', { first_name: 'Jan' });
  });
});

describe('DELETE /api/users/[id]', () => {
  it('returns 404 when the target user does not exist', async () => {
    targetUserRow = null;

    const { DELETE } = await import('@/app/api/users/[id]/route');
    const res = await DELETE(makeDeleteRequest(), makeParams('user-1'));

    expect(res.status).toBe(404);
    expect(assertOrgMembershipMock).not.toHaveBeenCalled();
    expect(deleteUserMock).not.toHaveBeenCalled();
  });

  it('returns 403 for a cross-tenant caller and never calls deleteUser', async () => {
    targetUserRow = { organization_id: 'org-victim' };
    const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
    assertOrgMembershipMock.mockRejectedValue(new OrgAccessError('Forbidden', 403));

    const { DELETE } = await import('@/app/api/users/[id]/route');
    const res = await DELETE(makeDeleteRequest(), makeParams('user-1'));

    expect(res.status).toBe(403);
    expect(deleteUserMock).not.toHaveBeenCalled();
  });

  it('deletes the user for a same-org caller', async () => {
    targetUserRow = { organization_id: 'org-a' };
    assertOrgMembershipMock.mockResolvedValue({ organizationId: 'org-a' });
    deleteUserMock.mockResolvedValue(undefined);

    const { DELETE } = await import('@/app/api/users/[id]/route');
    const res = await DELETE(makeDeleteRequest(), makeParams('user-1'));

    expect(res.status).toBe(200);
    expect(deleteUserMock).toHaveBeenCalledWith('user-1');
  });
});
