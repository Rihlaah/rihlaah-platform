import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuard from '@/lib/services/trip/trip-auth-guard';

const TRIP_ID = 'trip-uuid-1';

const assertTripOwnershipMock = vi.fn();
// Card #703: the answer follows the language of the request; these cases run in Dutch.
const requestLocaleMock = vi.hoisted(() => vi.fn(async () => 'nl'));
vi.mock('@/lib/i18n/server/request-app-locale', () => ({
  resolveRequestAppLocale: requestLocaleMock,
}));

vi.mock('@/lib/services/trip/trip-auth-guard', async () => {
  const actual = await vi.importActual<typeof TripAuthGuard>('@/lib/services/trip/trip-auth-guard');
  return {
    ...actual,
    assertTripOwnership: assertTripOwnershipMock,
  };
});

const refreshGroupsMock = vi.fn();
vi.mock('@/lib/services/trip/trip-group-refresh-service', () => ({
  refreshGroups: refreshGroupsMock,
}));

const { TripNotFoundOrForbidden } = await import('@/lib/services/trip/trip-auth-guard');
const { POST } = await import('@/app/api/trips/[tripId]/refresh-groups/route');

function buildRequest(): NextRequest {
  return new NextRequest(`https://preview.test/api/trips/${TRIP_ID}/refresh-groups`, {
    method: 'POST',
  });
}

function buildContext() {
  return { params: Promise.resolve({ tripId: TRIP_ID }) };
}

function mockAuthenticatedOwner(): void {
  assertTripOwnershipMock.mockResolvedValue({
    authUserId: 'auth-1',
    dbUserId: 'db-1',
    role: ['organizer'],
    organizationId: 'org-1',
  });
}

beforeEach(() => {
  assertTripOwnershipMock.mockReset();
  refreshGroupsMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/trips/[tripId]/refresh-groups', () => {
  it('TC-ROOM-07: returns 404 when the caller does not own the trip', async () => {
    assertTripOwnershipMock.mockRejectedValue(new TripNotFoundOrForbidden());

    const response = await POST(buildRequest(), buildContext());

    expect(response.status).toBe(404);
    expect(refreshGroupsMock).not.toHaveBeenCalled();
  });

  it('TC-ROOM-07: returns 409 TRIP_ARCHIVED with the Dutch message when the trip is archived', async () => {
    mockAuthenticatedOwner();
    refreshGroupsMock.mockRejectedValue(new Error('TRIP_ARCHIVED'));

    const response = await POST(buildRequest(), buildContext());
    const body = (await response.json()) as { error?: string };

    expect(response.status).toBe(409);
    expect(body).toEqual({
      code: 'TRIP_ARCHIVED',
      error: 'Deze reis is gearchiveerd en kan niet meer worden gewijzigd.',
    });
  });

  it('returns 404 when the trip cannot be found for group refresh', async () => {
    mockAuthenticatedOwner();
    refreshGroupsMock.mockResolvedValue(null);

    const response = await POST(buildRequest(), buildContext());
    const body = (await response.json()) as { error?: string };

    expect(response.status).toBe(404);
    expect(body).toEqual({ error: 'Trip not found' });
  });

  it('returns the refresh result on success', async () => {
    mockAuthenticatedOwner();
    refreshGroupsMock.mockResolvedValue({
      groupsCreated: 1,
      pilgrimsAssigned: 3,
      forcedSplits: 0,
      warnings: [],
    });

    const response = await POST(buildRequest(), buildContext());
    const body = (await response.json()) as { message?: string; pilgrimsAssigned?: number };

    expect(response.status).toBe(200);
    expect(body.message).toBe('Groups refreshed successfully');
    expect(body.pilgrimsAssigned).toBe(3);
  });
});
