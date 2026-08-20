import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const createAuthUserMock = vi.fn();
vi.mock('@/lib/services/auth/auth-user-service', () => ({
  createAuthUser: (...args: unknown[]) => createAuthUserMock(...args),
}));

const assertOrganizerOrAdminSessionMock = vi.fn();
// Keep the real module (so OrgAccessError stays a real class for the route's
// instanceof check) but swap the guard for a spy.
vi.mock('@/lib/services/trip/trip-auth-guard', async (importActual) => {
  const actual = await importActual<Record<string, unknown>>();
  return {
    ...actual,
    assertOrganizerOrAdminSession: (...args: unknown[]) =>
      assertOrganizerOrAdminSessionMock(...args),
  };
});

let ipCounter = 0;

function makeRequest(body: unknown): NextRequest {
  ipCounter += 1;
  return new NextRequest('https://preview.test/api/auth/create-user', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': `10.2.0.${ipCounter}`,
    },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  createAuthUserMock.mockReset();
  assertOrganizerOrAdminSessionMock.mockReset();
  assertOrganizerOrAdminSessionMock.mockResolvedValue({
    authUserId: 'auth-caller',
    dbUserId: 'db-caller',
    role: ['organizer'],
    organizationId: 'org-1',
  });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/auth/create-user', () => {
  it('returns 401 when there is no session', async () => {
    const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
    assertOrganizerOrAdminSessionMock.mockRejectedValue(new OrgAccessError('Unauthorized', 401));

    const { POST } = await import('@/app/api/auth/create-user/route');
    const res = await POST(makeRequest({ email: 'pilgrim@test.com' }));

    expect(res.status).toBe(401);
    expect(createAuthUserMock).not.toHaveBeenCalled();
  });

  it('returns 403 when the caller is not staff', async () => {
    const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
    assertOrganizerOrAdminSessionMock.mockRejectedValue(new OrgAccessError('Forbidden', 403));

    const { POST } = await import('@/app/api/auth/create-user/route');
    const res = await POST(makeRequest({ email: 'pilgrim@test.com' }));

    expect(res.status).toBe(403);
    expect(createAuthUserMock).not.toHaveBeenCalled();
  });

  it('creates the auth user and returns 200 for an authorized caller', async () => {
    createAuthUserMock.mockResolvedValue({
      success: true,
      userId: 'auth-new',
      wasAlreadyCreated: false,
    });

    const { POST } = await import('@/app/api/auth/create-user/route');
    const res = await POST(makeRequest({ email: 'pilgrim@test.com' }));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ success: true, userId: 'auth-new', wasAlreadyCreated: false });
    expect(createAuthUserMock).toHaveBeenCalledWith({
      email: 'pilgrim@test.com',
      password: 'TempPassword123!',
    });
  });
});
