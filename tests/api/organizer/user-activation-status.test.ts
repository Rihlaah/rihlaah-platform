import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { OrgAccessError } from '@/lib/services/trip/trip-auth-guard';

import { GET } from '@/app/api/organizer/users/[userId]/activation-status/route';

const findOrganizationActivationStatusMock = vi.hoisted(() => vi.fn());
const assertOrganizerSessionMock = vi.hoisted(() => vi.fn());

vi.mock('@/lib/services/auth/account-activation-service', () => ({
  findOrganizationActivationStatus: findOrganizationActivationStatusMock,
}));
vi.mock('@/lib/services/trip/trip-auth-guard', async (importActual) => ({
  ...(await importActual<Record<string, unknown>>()),
  assertOrganizerSession: assertOrganizerSessionMock,
}));

// Card #703: the error text follows the language of the request.
const requestLocaleMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/i18n/server/request-app-locale', () => ({
  resolveRequestAppLocale: requestLocaleMock,
}));

const USER_ID = '11111111-1111-4111-8111-111111111111';
const HTTP_OK = 200;
const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_NOT_FOUND = 404;

function callRoute(userId: string) {
  const request = new NextRequest(
    `https://app.rihlaah.test/api/organizer/users/${userId}/activation-status`,
  );
  return GET(request, { params: Promise.resolve({ userId }) });
}

beforeEach(() => {
  vi.clearAllMocks();
  assertOrganizerSessionMock.mockResolvedValue({ organizationId: 'org-1' });
  requestLocaleMock.mockResolvedValue('nl');
});

describe('GET /api/organizer/users/[userId]/activation-status', () => {
  it('answers the activation status within the caller organization', async () => {
    findOrganizationActivationStatusMock.mockResolvedValue({ activated: false });

    const response = await callRoute(USER_ID);

    expect(response.status).toBe(HTTP_OK);
    expect(await response.json()).toEqual({ activated: false });
    expect(findOrganizationActivationStatusMock).toHaveBeenCalledWith(USER_ID, 'org-1');
  });

  it('answers 404 for a user of another organization', async () => {
    findOrganizationActivationStatusMock.mockResolvedValue(null);

    expect((await callRoute(USER_ID)).status).toBe(HTTP_NOT_FOUND);
  });

  it('answers 401 without an organizer session', async () => {
    assertOrganizerSessionMock.mockRejectedValue(
      new OrgAccessError('Unauthorized', HTTP_UNAUTHORIZED),
    );

    expect((await callRoute(USER_ID)).status).toBe(HTTP_UNAUTHORIZED);
    expect(findOrganizationActivationStatusMock).not.toHaveBeenCalled();
  });

  it('answers 400 for a malformed id', async () => {
    const response = await callRoute('not-a-uuid');

    expect(response.status).toBe(HTTP_BAD_REQUEST);
    expect(await response.json()).toEqual({ error: 'Ongeldige gebruiker.' });
  });

  it('answers in the language of the request', async () => {
    requestLocaleMock.mockResolvedValue('ar');
    findOrganizationActivationStatusMock.mockResolvedValue(null);

    expect(await (await callRoute(USER_ID)).json()).toEqual({ error: 'المستخدم غير موجود.' });
    expect(await (await callRoute('x')).json()).toEqual({ error: 'مستخدم غير صالح.' });
  });

  it('answers in English for an English request', async () => {
    requestLocaleMock.mockResolvedValue('en');
    findOrganizationActivationStatusMock.mockResolvedValue(null);

    expect(await (await callRoute(USER_ID)).json()).toEqual({ error: 'User not found.' });
  });
});
