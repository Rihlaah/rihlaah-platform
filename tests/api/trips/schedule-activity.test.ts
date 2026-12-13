import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuard from '@/lib/services/trip/trip-auth-guard';

const assertTripOwnershipMock = vi.fn();

vi.mock('@/lib/services/trip/trip-auth-guard', async () => {
  const actual = await vi.importActual<typeof TripAuthGuard>('@/lib/services/trip/trip-auth-guard');
  return {
    ...actual,
    assertTripOwnership: assertTripOwnershipMock,
  };
});

const updateActivityMock = vi.fn();
const deleteActivityMock = vi.fn();

vi.mock('@/lib/services/trip/trip-activity-service', () => ({
  updateActivity: (...args: unknown[]) => updateActivityMock(...args),
  deleteActivity: (...args: unknown[]) => deleteActivityMock(...args),
}));

const { TripNotFoundOrForbidden } = await import('@/lib/services/trip/trip-auth-guard');
const { PUT, DELETE } = await import('@/app/api/trips/[tripId]/schedule/[activityId]/route');

const TRIP_ID = 'trip-uuid-1';
const ACTIVITY_ID = 'activity-uuid-1';

function buildContext() {
  return { params: Promise.resolve({ tripId: TRIP_ID, activityId: ACTIVITY_ID }) };
}

function buildPutRequest(
  body: unknown = { time: '10:00', name: 'Activiteit', date: '2026-01-01' },
): NextRequest {
  return new NextRequest(`https://preview.test/api/trips/${TRIP_ID}/schedule/${ACTIVITY_ID}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function buildDeleteRequest(): NextRequest {
  return new NextRequest(`https://preview.test/api/trips/${TRIP_ID}/schedule/${ACTIVITY_ID}`, {
    method: 'DELETE',
  });
}

function mockAuthenticatedOrganizer(): void {
  assertTripOwnershipMock.mockResolvedValue({
    authUserId: 'auth-1',
    dbUserId: 'db-1',
    role: ['organizer'],
    organizationId: 'org-1',
  });
}

beforeEach(() => {
  assertTripOwnershipMock.mockReset();
  updateActivityMock.mockReset();
  deleteActivityMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('PUT /api/trips/[tripId]/schedule/[activityId]', () => {
  it('returns 404 and never calls the service on a cross-tenant lookup', async () => {
    assertTripOwnershipMock.mockRejectedValue(new TripNotFoundOrForbidden());

    const response = await PUT(buildPutRequest(), buildContext());

    expect(response.status).toBe(404);
    expect(updateActivityMock).not.toHaveBeenCalled();
  });

  it('answers 400 "Onbekende tijdzone." when the zone is refused', async () => {
    mockAuthenticatedOrganizer();
    updateActivityMock.mockRejectedValue(new Error('INVALID_TIME_ZONE'));

    const response = await PUT(buildPutRequest(), buildContext());
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body).toEqual({ error: 'Onbekende tijdzone.', code: 'INVALID_TIME_ZONE' });
  });

  it('updates the activity and returns 200 when the caller owns the trip', async () => {
    mockAuthenticatedOrganizer();
    updateActivityMock.mockResolvedValue({ id: ACTIVITY_ID, name: 'Activiteit' });

    const response = await PUT(buildPutRequest(), buildContext());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(updateActivityMock).toHaveBeenCalledWith(
      expect.objectContaining({ tripId: TRIP_ID, activityId: ACTIVITY_ID }),
    );
  });
});

describe('DELETE /api/trips/[tripId]/schedule/[activityId]', () => {
  it('returns 404 and never calls the service on a cross-tenant lookup', async () => {
    assertTripOwnershipMock.mockRejectedValue(new TripNotFoundOrForbidden());

    const response = await DELETE(buildDeleteRequest(), buildContext());

    expect(response.status).toBe(404);
    expect(deleteActivityMock).not.toHaveBeenCalled();
  });

  it('deletes the activity and returns 200 when the caller owns the trip', async () => {
    mockAuthenticatedOrganizer();
    deleteActivityMock.mockResolvedValue(undefined);

    const response = await DELETE(buildDeleteRequest(), buildContext());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(deleteActivityMock).toHaveBeenCalledWith({ tripId: TRIP_ID, activityId: ACTIVITY_ID });
  });
});
