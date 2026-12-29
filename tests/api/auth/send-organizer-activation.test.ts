import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Card #703: the error text follows the language of the request.
const requestLocaleMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/i18n/server/request-app-locale', () => ({
  resolveRequestAppLocale: requestLocaleMock,
}));

const sendOrganizerActivationMock = vi.fn();
const isOrganizerOfOrganizationMock = vi.fn();
vi.mock('@/lib/services/auth/organizer-activation-service', () => ({
  sendOrganizerActivation: (...args: unknown[]) => sendOrganizerActivationMock(...args),
  isOrganizerOfOrganization: (...args: unknown[]) => isOrganizerOfOrganizationMock(...args),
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

function makeRequest(body: unknown): NextRequest {
  return new NextRequest('https://preview.test/api/auth/send-organizer-activation', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  requestLocaleMock.mockResolvedValue('nl');
  sendOrganizerActivationMock.mockReset();
  isOrganizerOfOrganizationMock.mockReset();
  isOrganizerOfOrganizationMock.mockResolvedValue(true);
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

describe('POST /api/auth/send-organizer-activation — session guard', () => {
  it('returns 401 when there is no session', async () => {
    const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
    assertOrganizerSessionMock.mockRejectedValue(new OrgAccessError('Unauthorized', 401));

    const { POST } = await import('@/app/api/auth/send-organizer-activation/route');
    const res = await POST(makeRequest({ email: 'organizer@test.com' }));

    expect(res.status).toBe(401);
    expect(sendOrganizerActivationMock).not.toHaveBeenCalled();
  });

  it('returns 403 when the caller is not staff', async () => {
    const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
    assertOrganizerSessionMock.mockRejectedValue(new OrgAccessError('Forbidden', 403));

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
    expect(sendOrganizerActivationMock).toHaveBeenCalledWith(
      'ahmed@testreisbureau.nl',
      'Ahmed',
      'org-1',
    );
  });

  it('returns 400 when the email is missing', async () => {
    const { POST } = await import('@/app/api/auth/send-organizer-activation/route');
    const response = await POST(makeRequest({ firstName: 'Ahmed' }));
    const body = (await response.json()) as { error: string };

    expect(response.status).toBe(400);
    expect(body.error).toBe('Email is required');
    expect(sendOrganizerActivationMock).not.toHaveBeenCalled();
  });

  it('refuses an email that is not an organizer of the caller organization', async () => {
    isOrganizerOfOrganizationMock.mockResolvedValue(false);

    const { POST } = await import('@/app/api/auth/send-organizer-activation/route');
    const response = await POST(makeRequest({ email: 'someone@other-org.nl' }));

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ code: 'FORBIDDEN', error: 'Geen toegang.' });
    expect(sendOrganizerActivationMock).not.toHaveBeenCalled();
    expect(isOrganizerOfOrganizationMock).toHaveBeenCalledWith('someone@other-org.nl', 'org-1');
  });

  it.each([
    ['en', 'No access.'],
    ['ar', 'لا يوجد وصول.'],
  ])('answers the refusal in the language of the request (%s)', async (locale, text) => {
    requestLocaleMock.mockResolvedValue(locale);
    isOrganizerOfOrganizationMock.mockResolvedValue(false);

    const { POST } = await import('@/app/api/auth/send-organizer-activation/route');
    const response = await POST(makeRequest({ email: 'someone@other-org.nl' }));

    expect(await response.json()).toEqual({ code: 'FORBIDDEN', error: text });
  });

  it('returns 502 with a Dutch message when link generation fails', async () => {
    sendOrganizerActivationMock.mockResolvedValue({
      success: false,
      error: 'Failed to generate activation link',
    });

    const { POST } = await import('@/app/api/auth/send-organizer-activation/route');
    const response = await POST(makeRequest({ email: 'ahmed@testreisbureau.nl' }));
    const body = (await response.json()) as { code: string; error: string };

    expect(response.status).toBe(502);
    expect(body).toEqual({
      code: 'ACTIVATION_MAIL_FAILED',
      error: 'De activatiemail kon niet worden verstuurd. Probeer het later opnieuw.',
    });
  });
});
