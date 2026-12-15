// @vitest-environment node
import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuard from '@/lib/services/trip/trip-auth-guard';

// Card #703: the guard and route texts follow the language of the request.
// No language signal = the Dutch (and technical English) text of before the
// card, byte for byte. `Accept-Language` is the browser, `x-app-locale` the
// mobile app.

const requestHeaders = vi.hoisted(() => ({ value: {} as Record<string, string> }));
vi.mock('next/headers', () => ({
  headers: async () => new Headers(requestHeaders.value),
  cookies: async () => ({ get: () => undefined, getAll: () => [] }),
}));

const sessionUser = vi.hoisted(() => ({ value: null as { id: string } | null }));
vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: sessionUser.value } }) },
  }),
}));
// A query chain that answers one canned row, whatever is asked.
const adminRow = vi.hoisted(() => ({ value: null as Record<string, unknown> | null }));
vi.mock('@/lib/supabase/admin', () => {
  const chain: Record<string, unknown> = {};
  for (const method of ['from', 'select', 'eq']) {
    chain[method] = () => chain;
  }
  chain.maybeSingle = async () => ({ data: adminRow.value, error: null });
  chain.single = chain.maybeSingle;
  return { getSupabaseAdmin: () => chain };
});
vi.mock('@/lib/repositories/group-repository', () => ({ groupService: {} }));

const assertTripOwnershipMock = vi.hoisted(() => vi.fn());
const assertOrgMembershipMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/services/trip/trip-auth-guard', async (importActual) => {
  const actual = await importActual<typeof TripAuthGuard>();
  return {
    ...actual,
    assertTripOwnership: assertTripOwnershipMock,
    // The real guard, unless a case lets the caller in.
    assertOrgMembership: (organizationId: string) =>
      assertOrgMembershipMock.getMockImplementation()
        ? assertOrgMembershipMock(organizationId)
        : actual.assertOrgMembership(organizationId),
  };
});
vi.mock('@/lib/services/pilgrim/pilgrim-delete-service', () => ({
  deletePilgrim: vi.fn(),
  PilgrimHasBookingError: class PilgrimHasBookingError extends Error {},
  PilgrimNotFoundError: class PilgrimNotFoundError extends Error {},
}));
vi.mock('@/lib/services/pilgrim/pilgrim-update-service', () => ({ updatePilgrim: vi.fn() }));

const LANGUAGES = {
  nl: {},
  en: { 'accept-language': 'en' },
  ar: { 'x-app-locale': 'ar' },
} as const;

beforeEach(() => {
  requestHeaders.value = {};
  sessionUser.value = null;
  adminRow.value = null;
  assertOrgMembershipMock.mockReset();
});

describe('OrgAccessError of the cookie-session guards', () => {
  it.each([
    ['nl', 'Unauthorized', 'Forbidden'],
    ['en', 'Unauthorized', 'Forbidden'],
    ['ar', 'غير مصرح لك بالدخول', 'ليس لديك صلاحية الوصول'],
  ] as const)('speaks %s', async (locale, unauthorized, forbidden) => {
    requestHeaders.value = LANGUAGES[locale];
    const { assertOrgMembership, assertOrganizerSession } =
      await import('@/lib/services/trip/trip-auth-guard');

    const refusal = await assertOrgMembership('org-1').catch((error: unknown) => error);

    expect(refusal).toMatchObject({ publicMessage: unauthorized, status: 401 });
    await expect(assertOrganizerSession()).rejects.toMatchObject({
      publicMessage: unauthorized,
      status: 401,
    });
    expect(forbidden).not.toBe(unauthorized);
  });

  it('keeps the status code and speaks Arabic for a Forbidden', async () => {
    requestHeaders.value = LANGUAGES.ar;
    sessionUser.value = { id: 'auth-1' };
    const { assertAccommodationOwnership } = await import('@/lib/services/trip/trip-auth-guard');

    await expect(assertAccommodationOwnership('missing')).rejects.toMatchObject({
      publicMessage: 'ليس لديك صلاحية الوصول',
      status: 403,
    });
  });
});

describe('guardOrganizer', () => {
  it.each([
    ['nl', 'Unauthorized - No authorization token found'],
    ['en', 'Unauthorized - No authorization token found'],
    ['ar', 'غير مصرح - لم يتم العثور على رمز التفويض'],
  ] as const)('answers a request without a token in %s', async (locale, message) => {
    requestHeaders.value = LANGUAGES[locale];
    const { guardOrganizer } = await import('@/lib/services/trip/trip-auth-guard');

    expect(await guardOrganizer(null)).toEqual({ user: null, error: message, status: 401 });
  });
});

describe('GET /api/trips/[tripId]/groups', () => {
  it.each([
    ['nl', 'Not found'],
    ['en', 'Not found'],
    ['ar', 'غير موجود'],
  ] as const)('answers a refused trip in %s', async (locale, message) => {
    requestHeaders.value = LANGUAGES[locale];
    const { TripNotFoundOrForbidden } = await import('@/lib/services/trip/trip-auth-guard');
    assertTripOwnershipMock.mockRejectedValue(new TripNotFoundOrForbidden());
    const { GET } = await import('@/app/api/trips/[tripId]/groups/route');

    const response = await GET(new NextRequest('https://app.rihlaah.test/api/trips/t/groups'), {
      params: Promise.resolve({ tripId: 't' }),
    });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: message });
  });
});

describe('DELETE /api/pilgrims/[id]', () => {
  it.each([
    ['nl', 'Pilgrim ID is required'],
    ['en', 'Pilgrim ID is required'],
    ['ar', 'معرف المسافر مطلوب'],
  ] as const)('answers a missing id in %s', async (locale, message) => {
    requestHeaders.value = LANGUAGES[locale];
    const { DELETE } = await import('@/app/api/pilgrims/[id]/route');

    const response = await DELETE(new NextRequest('https://app.rihlaah.test/api/pilgrims/x'), {
      params: Promise.resolve({ id: '' }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: message });
  });

  it.each([
    ['nl', 'Deze pelgrim heeft een boeking en kan niet worden verwijderd.'],
    ['en', 'This pilgrim has a booking and cannot be deleted.'],
    ['ar', 'لهذا المسافر حجز ولا يمكن حذفه.'],
  ] as const)('refuses a pilgrim with a booking in %s', async (locale, message) => {
    requestHeaders.value = LANGUAGES[locale];
    adminRow.value = { organization_id: 'org-1' };
    assertOrgMembershipMock.mockResolvedValue({});
    const { PilgrimHasBookingError, deletePilgrim } =
      await import('@/lib/services/pilgrim/pilgrim-delete-service');
    vi.mocked(deletePilgrim).mockRejectedValue(new PilgrimHasBookingError('p1'));
    const { DELETE } = await import('@/app/api/pilgrims/[id]/route');

    const response = await DELETE(new NextRequest('https://app.rihlaah.test/api/pilgrims/p1'), {
      params: Promise.resolve({ id: 'p1' }),
    });

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: message });
  });
});

describe('the catch-all for removed routes', () => {
  it.each([
    ['nl', 'Resource not found'],
    ['en', 'Resource not found'],
    ['ar', 'المورد غير موجود'],
  ] as const)('answers 404 in %s', async (locale, message) => {
    requestHeaders.value = LANGUAGES[locale];
    const { GET } = await import('@/app/api/[...unknown]/route');

    const response = await GET();

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: message });
  });
});
