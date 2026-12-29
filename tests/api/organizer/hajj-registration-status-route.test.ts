import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  OrganizerAuthError,
  OrganizerForbiddenError,
} from '@/lib/services/organizer/organizer-service-errors';

// Card #770: "Geen pakket", "Annuleren" and "Heropenen". The registration is read as the signed-in
// organiser first; only then does the service role call the status function.

const mocks = vi.hoisted(() => ({
  authenticateOrganizer: vi.fn(),
  createBearerUserClient: vi.fn(),
  fetchOrganizationHajjEnabled: vi.fn(),
  fetchHajjActionRegistration: vi.fn(),
  setHajjRegistrationStatus: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: mocks.authenticateOrganizer,
}));
vi.mock('@/lib/supabase/bearer', () => ({ createBearerUserClient: mocks.createBearerUserClient }));
vi.mock('@/lib/repositories/hajj-dashboard-repository', () => ({
  fetchOrganizationHajjEnabled: mocks.fetchOrganizationHajjEnabled,
}));
vi.mock('@/lib/repositories/hajj-dashboard-action-repository', () => ({
  fetchHajjActionRegistration: mocks.fetchHajjActionRegistration,
  setHajjRegistrationStatus: mocks.setHajjRegistrationStatus,
}));

const { POST } = await import('@/app/api/organizer/hajj/registrations/[id]/status/route');

const ID = '7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const USER_CLIENT = { marker: 'user-client' };
const CONTEXT = { params: Promise.resolve({ id: ID }) };

function request(body: unknown): NextRequest {
  return new NextRequest(`https://platform.test/api/organizer/hajj/registrations/${ID}/status`, {
    method: 'POST',
    headers: { authorization: 'Bearer token', 'x-organization-id': 'org-asked' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.authenticateOrganizer.mockResolvedValue({ userId: 'u', organizationId: 'org-1' });
  mocks.createBearerUserClient.mockReturnValue(USER_CLIENT);
  mocks.fetchOrganizationHajjEnabled.mockResolvedValue(true);
  mocks.fetchHajjActionRegistration.mockResolvedValue({ id: ID, status: 'new' });
  mocks.setHajjRegistrationStatus.mockResolvedValue({
    ok: true,
    data: { id: ID, status: 'no_package', status_reason: 'Vol' },
  });
});

describe('POST status: allowed', () => {
  it('reads as the organiser first and then changes the status with the resolved organisation', async () => {
    const response = await POST(request({ action: 'no_package', reason: '  Vol  ' }), CONTEXT);

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({ status: 'no_package', statusReason: 'Vol' });
    expect(mocks.fetchHajjActionRegistration).toHaveBeenCalledWith(USER_CLIENT, {
      registrationId: ID,
      organizationId: 'org-1',
    });
    expect(mocks.setHajjRegistrationStatus).toHaveBeenCalledWith({
      registrationId: ID,
      organizationId: 'org-1',
      action: 'no_package',
      reason: 'Vol',
    });
    expect(mocks.fetchHajjActionRegistration.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.setHajjRegistrationStatus.mock.invocationCallOrder[0],
    );
  });

  it('reopens without a reason', async () => {
    await POST(request({ action: 'reopen' }), CONTEXT);

    expect(mocks.setHajjRegistrationStatus).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'reopen', reason: null }),
    );
  });
});

describe('POST status: refused before the status function', () => {
  it.each([
    ['no reason for "no package"', { action: 'no_package' }],
    ['a blank reason for "cancel"', { action: 'cancel', reason: '   ' }],
    ['a reason over 500 characters', { action: 'cancel', reason: 'a'.repeat(501) }],
    ['an unknown action', { action: 'convert', reason: 'x' }],
    ['a body that is not JSON', 'not json'],
  ])('answers 422 for %s', async (_label, body) => {
    const response = await POST(request(body), CONTEXT);

    expect(response.status).toBe(422);
    expect((await response.json()).code).toBe('INVALID_PAYLOAD');
    expect(mocks.setHajjRegistrationStatus).not.toHaveBeenCalled();
  });

  it.each([
    [new OrganizerAuthError('x'), 401],
    [new OrganizerForbiddenError('x'), 403],
  ])('answers %s from the sign-in check', async (error, status) => {
    mocks.authenticateOrganizer.mockRejectedValue(error);

    const response = await POST(request({ action: 'reopen' }), CONTEXT);

    expect(response.status).toBe(status);
    expect(mocks.setHajjRegistrationStatus).not.toHaveBeenCalled();
  });

  it('answers 404 for a registration the organiser cannot read', async () => {
    mocks.fetchHajjActionRegistration.mockResolvedValue(null);

    const response = await POST(request({ action: 'reopen' }), CONTEXT);

    expect(response.status).toBe(404);
    expect(mocks.setHajjRegistrationStatus).not.toHaveBeenCalled();
  });

  it('answers 404 for an id that is no uuid, without a read', async () => {
    const response = await POST(request({ action: 'reopen' }), {
      params: Promise.resolve({ id: 'abc' }),
    });

    expect(response.status).toBe(404);
    expect(mocks.fetchHajjActionRegistration).not.toHaveBeenCalled();
  });

  it('says clearly that the module is off', async () => {
    mocks.fetchOrganizationHajjEnabled.mockResolvedValue(false);

    const response = await POST(request({ action: 'reopen' }), CONTEXT);

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      code: 'HAJJ_MODULE_DISABLED',
      error: 'De Hadj-module staat uit voor deze organisatie.',
    });
    expect(mocks.setHajjRegistrationStatus).not.toHaveBeenCalled();
  });
});

describe('POST status: refusals of the database', () => {
  it.each([
    ['REGISTRATION_NOT_FOUND', 404],
    ['REGISTRATION_CONVERTED', 409],
    ['INVALID_STATUS_CHANGE', 409],
    ['DUPLICATE_PASSPORT', 409],
    ['DUPLICATE_NUSUK_EMAIL', 409],
    ['INVALID_PAYLOAD', 422],
    ['HAJJ_MODULE_DISABLED', 409],
  ])('maps %s to %i with a Dutch message', async (code, status) => {
    mocks.setHajjRegistrationStatus.mockResolvedValue({ ok: false, code });

    const response = await POST(request({ action: 'reopen' }), CONTEXT);
    const body = await response.json();

    expect(response.status).toBe(status);
    expect(body.code).toBe(code);
    expect(body.error).toMatch(/\S/);
    expect(body.error).not.toContain(code);
    expect(body.error).not.toContain('hajj.');
  });

  it('hides an unexpected failure', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.setHajjRegistrationStatus.mockRejectedValue(new Error('relation secret_table'));

    const response = await POST(request({ action: 'reopen' }), CONTEXT);

    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toContain('secret_table');
  });
});
