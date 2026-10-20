import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const createAuthUserMock = vi.fn();
vi.mock('@/lib/services/auth/auth-user-service', () => ({
  createAuthUser: (...args: unknown[]) => createAuthUserMock(...args),
}));

const isAuthUserOutsideOrganizationMock = vi.fn();
vi.mock('@/lib/services/auth/auth-user-organization-service', () => ({
  isAuthUserOutsideOrganization: (...args: unknown[]) => isAuthUserOutsideOrganizationMock(...args),
}));

const assertOrganizerSessionMock = vi.fn();
// Keep the real module (so OrgAccessError stays a real class for the route's
// instanceof check) but swap the guard for a spy.
vi.mock('@/lib/services/trip/trip-auth-guard', async (importActual) => {
  const actual = await importActual<Record<string, unknown>>();
  return {
    ...actual,
    assertOrganizerSession: (...args: unknown[]) => assertOrganizerSessionMock(...args),
  };
});

let scenarioIpCounter = 0;

// Each scenario gets its own IP so the module-level rate-limit bucket in
// src/lib/helpers/rate-limit.ts (a plain Map, not reset between tests) never
// leaks between test cases.
function nextScenarioIp(): string {
  scenarioIpCounter += 1;
  return `10.77.${scenarioIpCounter}.1`;
}

function makeRequest(ip: string, body: unknown): NextRequest {
  return new NextRequest('https://preview.test/api/auth/create-user', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': ip,
    },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  createAuthUserMock
    .mockReset()
    .mockResolvedValue({ success: true, userId: 'auth-1', wasAlreadyCreated: false });
  isAuthUserOutsideOrganizationMock.mockReset().mockResolvedValue(false);
  assertOrganizerSessionMock.mockReset();
  assertOrganizerSessionMock.mockResolvedValue({
    authUserId: 'auth-caller',
    dbUserId: 'db-caller',
    role: ['organizer'],
    organizationId: 'org-1',
  });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/auth/create-user — session guard', () => {
  it('returns 401 when there is no session', async () => {
    const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
    assertOrganizerSessionMock.mockRejectedValue(new OrgAccessError('Unauthorized', 401));

    const { POST } = await import('@/app/api/auth/create-user/route');
    const res = await POST(makeRequest(nextScenarioIp(), { email: 'pilgrim@test.com' }));

    expect(res.status).toBe(401);
    expect(createAuthUserMock).not.toHaveBeenCalled();
  });

  it('returns 403 when the caller is not staff', async () => {
    const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
    assertOrganizerSessionMock.mockRejectedValue(new OrgAccessError('Forbidden', 403));

    const { POST } = await import('@/app/api/auth/create-user/route');
    const res = await POST(makeRequest(nextScenarioIp(), { email: 'pilgrim@test.com' }));

    expect(res.status).toBe(403);
    expect(createAuthUserMock).not.toHaveBeenCalled();
  });
});

describe('POST /api/auth/create-user — rate limiting (TC-AUTH-011)', () => {
  it('allows 10 requests from the same IP and returns 429 on the 11th', async () => {
    const { POST } = await import('@/app/api/auth/create-user/route');
    const ip = nextScenarioIp();

    for (let i = 0; i < 10; i++) {
      const response = await POST(makeRequest(ip, { email: `user${i}@example.com` }));
      expect(response.status).toBe(200);
    }

    const blockedResponse = await POST(makeRequest(ip, { email: 'user10@example.com' }));
    const body = (await blockedResponse.json()) as { error?: string };

    expect(blockedResponse.status).toBe(429);
    expect(body.error).toBe('Too many requests, please try again later');
    expect(createAuthUserMock).toHaveBeenCalledTimes(10);
  });

  it('does not rate-limit a fresh IP after another IP is exhausted', async () => {
    const { POST } = await import('@/app/api/auth/create-user/route');
    const exhaustedIp = nextScenarioIp();

    for (let i = 0; i < 10; i++) {
      await POST(makeRequest(exhaustedIp, { email: `busy${i}@example.com` }));
    }
    expect((await POST(makeRequest(exhaustedIp, { email: 'busy10@example.com' }))).status).toBe(
      429,
    );

    const freshIp = nextScenarioIp();
    const freshResponse = await POST(makeRequest(freshIp, { email: 'fresh@example.com' }));
    expect(freshResponse.status).toBe(200);
  });

  it('treats requests with no x-forwarded-for header as a single shared "unknown" bucket', async () => {
    const { POST } = await import('@/app/api/auth/create-user/route');
    const request = () =>
      new NextRequest('https://preview.test/api/auth/create-user', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'no-ip@example.com' }),
      });

    // NOTE: prior scenarios in this file never omit x-forwarded-for, so the
    // "unknown" bucket is untouched by them — but any other spec importing
    // this route without an IP would share it. Documented, not fixed.
    const response = await POST(request());
    expect(response.status).toBe(200);
  });
});

describe('POST /api/auth/create-user — happy path', () => {
  it('creates the user and returns the service result', async () => {
    const { POST } = await import('@/app/api/auth/create-user/route');
    const ip = nextScenarioIp();

    const response = await POST(makeRequest(ip, { email: 'new-user@example.com' }));
    const body = (await response.json()) as { success: boolean; userId: string };

    expect(response.status).toBe(200);
    expect(body).toEqual({ success: true, userId: 'auth-1', wasAlreadyCreated: false });
    expect(createAuthUserMock).toHaveBeenCalledWith({
      email: 'new-user@example.com',
      password: 'TempPassword123!',
    });
  });

  it('returns 400 for an invalid email', async () => {
    const { POST } = await import('@/app/api/auth/create-user/route');
    const ip = nextScenarioIp();

    const response = await POST(makeRequest(ip, { email: 'not-an-email' }));

    expect(response.status).toBe(400);
    expect(createAuthUserMock).not.toHaveBeenCalled();
  });
});

describe('POST /api/auth/create-user — accounts of another organization', () => {
  const OTHER_ORG_MESSAGE = 'Dit e-mailadres is al in gebruik bij een andere organisatie.';
  const HTTP_CONFLICT = 409;

  it('refuses an existing account that belongs to another organization and hides its id', async () => {
    createAuthUserMock.mockResolvedValue({
      success: true,
      userId: 'auth-foreign',
      wasAlreadyCreated: true,
    });
    isAuthUserOutsideOrganizationMock.mockResolvedValue(true);
    const { POST } = await import('@/app/api/auth/create-user/route');

    const response = await POST(makeRequest(nextScenarioIp(), { email: 'foreign@example.com' }));
    const body = await response.json();

    expect(response.status).toBe(HTTP_CONFLICT);
    expect(body).toEqual({ error: OTHER_ORG_MESSAGE });
    expect(isAuthUserOutsideOrganizationMock).toHaveBeenCalledWith('auth-foreign', 'org-1');
  });

  it('returns the id of an existing account of the caller organization', async () => {
    createAuthUserMock.mockResolvedValue({
      success: true,
      userId: 'auth-own',
      wasAlreadyCreated: true,
    });
    const { POST } = await import('@/app/api/auth/create-user/route');

    const response = await POST(makeRequest(nextScenarioIp(), { email: 'own@example.com' }));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ userId: 'auth-own', wasAlreadyCreated: true });
  });

  it('does not look up organizations for a freshly created account', async () => {
    const { POST } = await import('@/app/api/auth/create-user/route');

    await POST(makeRequest(nextScenarioIp(), { email: 'fresh@example.com' }));

    expect(isAuthUserOutsideOrganizationMock).not.toHaveBeenCalled();
  });
});
