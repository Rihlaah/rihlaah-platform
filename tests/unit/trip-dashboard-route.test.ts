import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuard from '@/lib/services/trip/trip-auth-guard';

const assertTripOwnershipMock = vi.fn();
const getTripDashboardDataMock = vi.fn();

vi.mock('@/lib/services/trip/trip-dashboard-service', () => ({
  getTripDashboardData: (...args: unknown[]) => getTripDashboardDataMock(...args),
}));

// TripNotFoundOrForbidden must be the REAL class — the route checks
// `error instanceof TripNotFoundOrForbidden`, so a mocked stand-in class
// would silently fall through to the generic 500 branch.
vi.mock('@/lib/services/trip/trip-auth-guard', async () => {
  const actual = await vi.importActual<typeof TripAuthGuard>('@/lib/services/trip/trip-auth-guard');
  return {
    ...actual,
    assertTripOwnership: (...args: unknown[]) => assertTripOwnershipMock(...args),
  };
});

const TRIP_ID = '00000000-0000-0000-0000-00000000aaaa';

function makeParams(): { params: Promise<{ tripId: string }> } {
  return { params: Promise.resolve({ tripId: TRIP_ID }) };
}

beforeEach(() => {
  assertTripOwnershipMock.mockReset();
  getTripDashboardDataMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('TC-TRIP-004: GET /api/trips/[tripId]/dashboard', () => {
  it('returns 200 with the dashboard data for an owned trip', async () => {
    assertTripOwnershipMock.mockResolvedValue({
      authUserId: 'auth-1',
      dbUserId: 'user-1',
      role: ['organizer'],
      organizationId: 'org-1',
    });
    getTripDashboardDataMock.mockResolvedValue({ id: TRIP_ID, trip_name: 'Umrah Regres Test' });

    const { GET } = await import('@/app/api/trips/[tripId]/dashboard/route');
    const request = new Request(`https://preview.test/api/trips/${TRIP_ID}/dashboard`);
    const response = await GET(request as never, makeParams());
    const body = (await response.json()) as { id: string };

    expect(response.status).toBe(200);
    expect(body.id).toBe(TRIP_ID);
    expect(getTripDashboardDataMock).toHaveBeenCalledWith(TRIP_ID);
  });

  it('returns 404 when the trip does not exist or is not owned by the caller', async () => {
    const { TripNotFoundOrForbidden } = await vi.importActual<typeof TripAuthGuard>(
      '@/lib/services/trip/trip-auth-guard',
    );
    assertTripOwnershipMock.mockRejectedValue(new TripNotFoundOrForbidden());

    const { GET } = await import('@/app/api/trips/[tripId]/dashboard/route');
    const request = new Request(
      'https://preview.test/api/trips/00000000-0000-0000-0000-000000000000/dashboard',
    );
    const response = await GET(request as never, makeParams());
    const body = (await response.json()) as { error: string };

    expect(response.status).toBe(404);
    expect(body.error).toBe('Not found');
    expect(getTripDashboardDataMock).not.toHaveBeenCalled();
  });

  it('returns 500 for an unexpected error without leaking its message', async () => {
    assertTripOwnershipMock.mockResolvedValue({
      authUserId: 'auth-1',
      dbUserId: 'user-1',
      role: ['organizer'],
      organizationId: 'org-1',
    });
    getTripDashboardDataMock.mockRejectedValue(new Error('connection pool exhausted'));

    const { GET } = await import('@/app/api/trips/[tripId]/dashboard/route');
    const request = new Request(`https://preview.test/api/trips/${TRIP_ID}/dashboard`);
    const response = await GET(request as never, makeParams());
    const body = (await response.json()) as { error: string };

    expect(response.status).toBe(500);
    expect(body.error).not.toContain('connection pool exhausted');
  });
});
