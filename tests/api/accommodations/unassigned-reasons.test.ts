import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuard from '@/lib/services/trip/trip-auth-guard';

const assertAccommodationOwnershipMock = vi.fn();

vi.mock('@/lib/services/trip/trip-auth-guard', async () => {
  const actual = await vi.importActual<typeof TripAuthGuard>('@/lib/services/trip/trip-auth-guard');
  return {
    ...actual,
    assertAccommodationOwnership: assertAccommodationOwnershipMock,
  };
});

const getUnassignedReasonsForAccommodationMock = vi.fn();

vi.mock('@/lib/services/room-assignment/unassigned-pilgrim-reasons-fetch-service', () => ({
  getUnassignedReasonsForAccommodation: (...args: unknown[]) =>
    getUnassignedReasonsForAccommodationMock(...args),
}));

const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
const { GET } = await import('@/app/api/accommodations/[accommodationId]/unassigned-reasons/route');

const ACCOMMODATION_ID = 'accommodation-uuid-1';

function buildRequest(): NextRequest {
  return new NextRequest(
    `https://preview.test/api/accommodations/${ACCOMMODATION_ID}/unassigned-reasons`,
  );
}

function buildContext() {
  return { params: Promise.resolve({ accommodationId: ACCOMMODATION_ID }) };
}

function mockAuthenticatedMember(): void {
  assertAccommodationOwnershipMock.mockResolvedValue({
    authUserId: 'auth-1',
    dbUserId: 'db-1',
    role: ['organizer'],
    organizationId: 'org-1',
  });
}

beforeEach(() => {
  assertAccommodationOwnershipMock.mockReset();
  getUnassignedReasonsForAccommodationMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('GET /api/accommodations/[accommodationId]/unassigned-reasons', () => {
  it('returns the guard status and never calls the service on a cross-tenant lookup', async () => {
    assertAccommodationOwnershipMock.mockRejectedValue(new OrgAccessError('Forbidden', 403));

    const response = await GET(buildRequest(), buildContext());

    expect(response.status).toBe(403);
    expect(getUnassignedReasonsForAccommodationMock).not.toHaveBeenCalled();
  });

  it('returns 200 with the reasons when the caller owns the accommodation', async () => {
    mockAuthenticatedMember();
    getUnassignedReasonsForAccommodationMock.mockResolvedValue([{ pilgrimId: 'p-1' }]);

    const response = await GET(buildRequest(), buildContext());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual([{ pilgrimId: 'p-1' }]);
    expect(getUnassignedReasonsForAccommodationMock).toHaveBeenCalledWith(ACCOMMODATION_ID);
  });

  it('returns a generic 500 when an unexpected error is thrown', async () => {
    mockAuthenticatedMember();
    getUnassignedReasonsForAccommodationMock.mockRejectedValue(new Error('boom'));

    const response = await GET(buildRequest(), buildContext());
    const body = (await response.json()) as { error?: string };

    expect(response.status).toBe(500);
    expect(body.error).not.toMatch(/boom/);
  });
});
