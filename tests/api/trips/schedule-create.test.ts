import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuard from '@/lib/services/trip/trip-auth-guard';

const assertTripOwnershipMock = vi.fn();
const createSingleActivityMock = vi.fn();

vi.mock('@/lib/services/trip/trip-auth-guard', async () => {
  const actual = await vi.importActual<typeof TripAuthGuard>('@/lib/services/trip/trip-auth-guard');
  return { ...actual, assertTripOwnership: assertTripOwnershipMock };
});

vi.mock('@/lib/services/trip/trip-archive-guard', () => ({
  isTripArchivedById: vi.fn().mockResolvedValue(false),
}));

vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: vi.fn() }));

vi.mock('@/lib/services/trip/trip-schedule-service', () => ({
  createSingleActivity: (...args: unknown[]) => createSingleActivityMock(...args),
  fetchTripActivities: vi.fn(),
  generateBulkActivities: vi.fn(),
  insertActivityNotification: vi.fn(),
}));

const { POST } = await import('@/app/api/trips/[tripId]/schedule/route');

const TRIP_ID = 'trip-uuid-1';

function buildPostRequest(body: unknown): NextRequest {
  return new NextRequest(`https://preview.test/api/trips/${TRIP_ID}/schedule`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  assertTripOwnershipMock.mockReset();
  createSingleActivityMock.mockReset();
  assertTripOwnershipMock.mockResolvedValue({ authUserId: 'auth-1' });
});

describe('POST /api/trips/[tripId]/schedule with a time zone', () => {
  const body = { date: '2026-12-14', time: '14:15', name: 'Ontbijt', time_zone: 'Asia/Jakarta' };
  const context = { params: Promise.resolve({ tripId: TRIP_ID }) };

  it('passes the zone to the service', async () => {
    createSingleActivityMock.mockResolvedValue({ id: 'activity-1', time_zone: 'Asia/Jakarta' });

    const response = await POST(buildPostRequest(body), context);

    expect(response.status).toBe(200);
    expect(createSingleActivityMock).toHaveBeenCalledWith(
      TRIP_ID,
      expect.objectContaining({ time_zone: 'Asia/Jakarta' }),
    );
  });

  it('answers 400 "Onbekende tijdzone." when the zone is refused', async () => {
    createSingleActivityMock.mockRejectedValue(new Error('INVALID_TIME_ZONE'));

    const response = await POST(buildPostRequest(body), context);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: 'Onbekende tijdzone.',
      code: 'INVALID_TIME_ZONE',
    });
  });
});
