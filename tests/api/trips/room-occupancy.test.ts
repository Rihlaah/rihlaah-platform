import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuard from '@/lib/services/trip/trip-auth-guard';

const TRIP_ID = 'trip-uuid-1';

const assertTripOwnershipMock = vi.fn();
vi.mock('@/lib/services/trip/trip-auth-guard', async () => {
  const actual = await vi.importActual<typeof TripAuthGuard>('@/lib/services/trip/trip-auth-guard');
  return {
    ...actual,
    assertTripOwnership: assertTripOwnershipMock,
  };
});

const getRoomOccupancyForTripMock = vi.fn();
vi.mock('@/lib/services/trip/trip-room-occupancy-service', () => ({
  getRoomOccupancyForTrip: getRoomOccupancyForTripMock,
}));

const { TripNotFoundOrForbidden } = await import('@/lib/services/trip/trip-auth-guard');
const { GET } = await import('@/app/api/trips/[tripId]/room-occupancy/route');

function buildRequest(): NextRequest {
  return new NextRequest(`https://preview.test/api/trips/${TRIP_ID}/room-occupancy`);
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
  getRoomOccupancyForTripMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('GET /api/trips/[tripId]/room-occupancy', () => {
  it('TC-ROOM-05: returns 404 with a generic body when the trip is not owned by the caller', async () => {
    assertTripOwnershipMock.mockRejectedValue(new TripNotFoundOrForbidden());

    const response = await GET(buildRequest(), buildContext());
    const body = (await response.json()) as { error?: string };

    expect(response.status).toBe(404);
    expect(body).toEqual({ error: 'Not found' });
  });

  it('TC-ROOM-05: never leaks another organization data when ownership fails', async () => {
    assertTripOwnershipMock.mockRejectedValue(new TripNotFoundOrForbidden());

    const response = await GET(buildRequest(), buildContext());

    expect(response.status).toBe(404);
    expect(getRoomOccupancyForTripMock).not.toHaveBeenCalled();
  });

  it('returns accommodations with a private cache header for the owning organization', async () => {
    mockAuthenticatedOwner();
    getRoomOccupancyForTripMock.mockResolvedValue([{ id: 'accom-1' }]);

    const response = await GET(buildRequest(), buildContext());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ accommodations: [{ id: 'accom-1' }], success: true });
    expect(response.headers.get('Cache-Control')).toContain('private');
  });
});
