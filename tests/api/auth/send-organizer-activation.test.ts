import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sendOrganizerActivationMock = vi.fn();
vi.mock('@/lib/services/auth/organizer-activation-service', () => ({
  sendOrganizerActivation: (...args: unknown[]) => sendOrganizerActivationMock(...args),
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

function makeRequest(body: unknown): NextRequest {
  return new NextRequest('https://preview.test/api/auth/send-organizer-activation', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  sendOrganizerActivationMock.mockReset();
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

describe('POST /api/auth/send-organizer-activation — session guard', () => {
  it('returns 401 when there is no session', async () => {
    const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
    assertOrganizerOrAdminSessionMock.mockRejectedValue(new OrgAccessError('Unauthorized', 401));

    const { POST } = await import('@/app/api/auth/send-organizer-activation/route');
    const res = await POST(makeRequest({ email: 'organizer@test.com' }));

    expect(res.status).toBe(401);
    expect(sendOrganizerActivationMock).not.toHaveBeenCalled();
  });

  it('returns 403 when the caller is not staff', async () => {
    const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
    assertOrganizerOrAdminSessionMock.mockRejectedValue(new OrgAccessError('Forbidden', 403));

    const { POST } = await import('@/app/api/auth/send-organizer-activation/route');
    const res = await POST(makeRequest({ email: 'organizer@test.com' }));

    expect(res.status).toBe(403);
    expect(sendOrganizerActivationMock).not.toHaveBeenCalled();
  });
});

describe('TC-ONBOARD-003: POST /api/auth/send-organizer-activation', () => {
  it('sends the activation email and returns 200 with success:true', async () => {
    sendOrganizerActivationMock.mockResolvedValue({ success: true });

    const { POST } = await import('@/app/api/auth/send-organizer-activation/route');
    const response = await POST(
      makeRequest({ email: 'ahmed@testreisbureau.nl', firstName: 'Ahmed' }),
    );
    const body = (await response.json()) as { success: boolean; message: string };

    expect(response.status).toBe(200);
    expect(body).toEqual({ success: true, message: 'Activation email sent successfully' });
    expect(sendOrganizerActivationMock).toHaveBeenCalledWith('ahmed@testreisbureau.nl', 'Ahmed');
  });

  it('returns 400 when the email is missing', async () => {
    const { POST } = await import('@/app/api/auth/send-organizer-activation/route');
    const response = await POST(makeRequest({ firstName: 'Ahmed' }));
    const body = (await response.json()) as { error: string };

    expect(response.status).toBe(400);
    expect(body.error).toBe('Email is required');
    expect(sendOrganizerActivationMock).not.toHaveBeenCalled();
  });

  it('returns 500 with the service error when link generation fails', async () => {
    sendOrganizerActivationMock.mockResolvedValue({
      success: false,
      error: 'Failed to generate activation link',
    });

    const { POST } = await import('@/app/api/auth/send-organizer-activation/route');
    const response = await POST(makeRequest({ email: 'ahmed@testreisbureau.nl' }));
    const body = (await response.json()) as { error: string };

    expect(response.status).toBe(500);
    expect(body.error).toBe('Failed to generate activation link');
  });
});
