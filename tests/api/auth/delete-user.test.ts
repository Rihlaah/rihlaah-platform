import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const findUserByEmailMock = vi.fn();
const deleteAuthUserMock = vi.fn();
vi.mock('@/lib/services/auth/auth-user-service', () => ({
  findUserByEmail: (...args: unknown[]) => findUserByEmailMock(...args),
  deleteAuthUser: (...args: unknown[]) => deleteAuthUserMock(...args),
}));

const assertOrganizerOrAdminSessionMock = vi.fn();
const assertOrgMembershipMock = vi.fn();
// Keep the real module (so OrgAccessError stays a real class for the route's
// instanceof check) but swap the guards for spies.
vi.mock('@/lib/services/trip/trip-auth-guard', async (importActual) => {
  const actual = await importActual<Record<string, unknown>>();
  return {
    ...actual,
    assertOrganizerOrAdminSession: (...args: unknown[]) =>
      assertOrganizerOrAdminSessionMock(...args),
    assertOrgMembership: (...args: unknown[]) => assertOrgMembershipMock(...args),
  };
});

const maybeSingleMock = vi.fn();
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: maybeSingleMock }),
      }),
    }),
  }),
}));

function makeRequest(method: 'DELETE' | 'POST', body: unknown): NextRequest {
  return new NextRequest('https://preview.test/api/auth/delete-user', {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  findUserByEmailMock.mockReset();
  deleteAuthUserMock.mockReset();
  assertOrganizerOrAdminSessionMock.mockReset();
  assertOrgMembershipMock.mockReset();
  maybeSingleMock.mockReset();

  assertOrganizerOrAdminSessionMock.mockResolvedValue({
    authUserId: 'auth-caller',
    dbUserId: 'db-caller',
    role: ['organizer'],
    organizationId: 'org-1',
  });
  // Default: target belongs to the caller's org.
  maybeSingleMock.mockResolvedValue({ data: { organization_id: 'org-1' }, error: null });
  assertOrgMembershipMock.mockResolvedValue({
    authUserId: 'auth-caller',
    dbUserId: 'db-caller',
    role: ['organizer'],
    organizationId: 'org-1',
  });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('DELETE /api/auth/delete-user', () => {
  it('returns 401 when there is no session', async () => {
    const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
    assertOrganizerOrAdminSessionMock.mockRejectedValue(new OrgAccessError('Unauthorized', 401));

    const { DELETE } = await import('@/app/api/auth/delete-user/route');
    const res = await DELETE(makeRequest('DELETE', { email: 'pilgrim@test.com' }));

    expect(res.status).toBe(401);
    expect(findUserByEmailMock).not.toHaveBeenCalled();
  });

  it('returns 403 when the caller is not staff', async () => {
    const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
    assertOrganizerOrAdminSessionMock.mockRejectedValue(new OrgAccessError('Forbidden', 403));

    const { DELETE } = await import('@/app/api/auth/delete-user/route');
    const res = await DELETE(makeRequest('DELETE', { email: 'pilgrim@test.com' }));

    expect(res.status).toBe(403);
    expect(findUserByEmailMock).not.toHaveBeenCalled();
  });

  it('returns 404 when the target user does not exist', async () => {
    findUserByEmailMock.mockResolvedValue(null);

    const { DELETE } = await import('@/app/api/auth/delete-user/route');
    const res = await DELETE(makeRequest('DELETE', { email: 'nobody@test.com' }));

    expect(res.status).toBe(404);
    expect(deleteAuthUserMock).not.toHaveBeenCalled();
  });

  it('returns 404 (not 403) when the target belongs to a different org', async () => {
    const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
    findUserByEmailMock.mockResolvedValue({ id: 'auth-target' });
    maybeSingleMock.mockResolvedValue({ data: { organization_id: 'org-2' }, error: null });
    assertOrgMembershipMock.mockRejectedValue(new OrgAccessError('Forbidden', 403));

    const { DELETE } = await import('@/app/api/auth/delete-user/route');
    const res = await DELETE(makeRequest('DELETE', { email: 'other-org@test.com' }));

    expect(res.status).toBe(404);
    expect(deleteAuthUserMock).not.toHaveBeenCalled();
  });

  it('deletes the user and returns 200 for a same-tenant target', async () => {
    findUserByEmailMock.mockResolvedValue({ id: 'auth-target' });
    deleteAuthUserMock.mockResolvedValue({ success: true });

    const { DELETE } = await import('@/app/api/auth/delete-user/route');
    const res = await DELETE(makeRequest('DELETE', { email: 'pilgrim@test.com' }));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ success: true, userId: 'auth-target' });
    expect(deleteAuthUserMock).toHaveBeenCalledWith('auth-target');
  });
});

describe('POST /api/auth/delete-user', () => {
  it('returns 401 when there is no session', async () => {
    const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
    assertOrganizerOrAdminSessionMock.mockRejectedValue(new OrgAccessError('Unauthorized', 401));

    const { POST } = await import('@/app/api/auth/delete-user/route');
    const res = await POST(makeRequest('POST', { userId: 'auth-target' }));

    expect(res.status).toBe(401);
    expect(deleteAuthUserMock).not.toHaveBeenCalled();
  });

  it('returns 404 (not 403) when the target belongs to a different org', async () => {
    const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
    maybeSingleMock.mockResolvedValue({ data: { organization_id: 'org-2' }, error: null });
    assertOrgMembershipMock.mockRejectedValue(new OrgAccessError('Forbidden', 403));

    const { POST } = await import('@/app/api/auth/delete-user/route');
    const res = await POST(makeRequest('POST', { userId: 'auth-target' }));

    expect(res.status).toBe(404);
    expect(deleteAuthUserMock).not.toHaveBeenCalled();
  });

  it('deletes by userId and returns 200 for a same-tenant target', async () => {
    deleteAuthUserMock.mockResolvedValue({ success: true });

    const { POST } = await import('@/app/api/auth/delete-user/route');
    const res = await POST(makeRequest('POST', { userId: 'auth-target' }));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ success: true, userId: 'auth-target' });
    expect(deleteAuthUserMock).toHaveBeenCalledWith('auth-target');
  });
});
