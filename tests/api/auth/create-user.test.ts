import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const createAuthUserMock = vi.fn();
vi.mock('@/lib/services/auth/auth-user-service', () => ({
  createAuthUser: (...args: unknown[]) => createAuthUserMock(...args),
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

// UC-PLAT-011: the route counts in Postgres (rpc_consume_rate_limit). This
// fake keeps one counter per key outside the route module, like the database
// does across server instances.
const RATE_LIMIT_WINDOW_SECONDS = 900;
const sharedCounters = new Map<string, number>();
const rateLimitRpcMock = vi.fn(async (_name: string, args: Record<string, unknown>) => {
  const key = String(args.p_key);
  const hits = (sharedCounters.get(key) ?? 0) + 1;
  sharedCounters.set(key, hits);
  const allowed = hits <= Number(args.p_limit);
  return {
    data: [{ allowed, retry_after_seconds: allowed ? null : RATE_LIMIT_WINDOW_SECONDS }],
    error: null,
  };
});
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ rpc: rateLimitRpcMock }),
}));

let scenarioIpCounter = 0;

// Each scenario gets its own IP so the shared counters never leak between
// test cases.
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
    const body = (await blockedResponse.json()) as { error?: string; userId?: string };

    expect(blockedResponse.status).toBe(429);
    expect(body.error).toBe('Te veel verzoeken. Probeer het over 900 seconden opnieuw.');
    expect(body.userId).toBeUndefined();
    expect(blockedResponse.headers.get('Retry-After')).toBe('900');
    expect(createAuthUserMock).toHaveBeenCalledTimes(10);
  });

  it('counts in the shared limiter: 10 per IP per 15 minutes', async () => {
    const { POST } = await import('@/app/api/auth/create-user/route');

    await POST(makeRequest(nextScenarioIp(), { email: 'counted@example.com' }));

    expect(rateLimitRpcMock).toHaveBeenCalledWith('rpc_consume_rate_limit', {
      p_key: expect.stringMatching(/^create-user:[0-9a-f]{64}$/),
      p_limit: 10,
      p_window_seconds: RATE_LIMIT_WINDOW_SECONDS,
    });
  });

  it('refuses the 11th request even when it reaches a fresh server instance', async () => {
    const ip = nextScenarioIp();
    for (let i = 0; i < 10; i++) {
      const { POST } = await import('@/app/api/auth/create-user/route');
      await POST(makeRequest(ip, { email: 'geen-e-mail' }));
    }

    vi.resetModules();
    const { POST: freshInstancePost } = await import('@/app/api/auth/create-user/route');
    const response = await freshInstancePost(makeRequest(ip, { email: 'late@example.com' }));

    expect(response.status).toBe(429);
    expect(createAuthUserMock).not.toHaveBeenCalled();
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

describe('POST /api/auth/create-user — users in several organisations', () => {
  it('returns the existing auth user so one account can serve several organisations', async () => {
    createAuthUserMock.mockResolvedValue({
      success: true,
      userId: 'auth-shared',
      wasAlreadyCreated: true,
    });
    const { POST } = await import('@/app/api/auth/create-user/route');

    const response = await POST(makeRequest(nextScenarioIp(), { email: 'shared@example.com' }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      success: true,
      userId: 'auth-shared',
      wasAlreadyCreated: true,
    });
  });
});
