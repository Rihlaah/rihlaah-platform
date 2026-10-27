import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuard from '@/lib/services/trip/trip-auth-guard';

// Card #506: a trip with bookings that are not cancelled is never deleted.

const TRIP_ID = 'trip-uuid-1';

const assertTripOwnershipMock = vi.fn();
vi.mock('@/lib/services/trip/trip-auth-guard', async () => ({
  ...(await vi.importActual<typeof TripAuthGuard>('@/lib/services/trip/trip-auth-guard')),
  assertTripOwnership: assertTripOwnershipMock,
}));

vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: vi.fn() }));

let activeBookingCount = 0;
const bookingFilters: Array<[string, string, unknown]> = [];
const tripDeleteMock = vi.fn();

function makeBookingsQuery() {
  const chain = {
    eq: (column: string, value: unknown) => (bookingFilters.push(['eq', column, value]), chain),
    neq: (column: string, value: unknown) => {
      bookingFilters.push(['neq', column, value]);
      return Promise.resolve({ count: activeBookingCount, error: null });
    },
  };
  return chain;
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) =>
      table === 'bookings'
        ? { select: () => makeBookingsQuery() }
        : {
            delete: () => ({
              eq: (column: string, value: unknown) => {
                tripDeleteMock(column, value);
                return Promise.resolve({ error: null });
              },
            }),
          },
  }),
}));

const { TripNotFoundOrForbidden } = await import('@/lib/services/trip/trip-auth-guard');
const { DELETE } = await import('@/app/api/trips/[tripId]/route');

function callDelete() {
  const request = new NextRequest(`https://preview.test/api/trips/${TRIP_ID}`, {
    method: 'DELETE',
  });
  return DELETE(request, { params: Promise.resolve({ tripId: TRIP_ID }) });
}

beforeEach(() => {
  assertTripOwnershipMock.mockReset().mockResolvedValue({ organizationId: 'org-1' });
  tripDeleteMock.mockReset();
  bookingFilters.length = 0;
  activeBookingCount = 0;
});

describe('DELETE /api/trips/[tripId]', () => {
  it('refuses with 409 TRIP_HAS_BOOKINGS and the count when bookings remain', async () => {
    activeBookingCount = 3;

    const response = await callDelete();

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      code: 'TRIP_HAS_BOOKINGS',
      error: 'Deze reis heeft 3 boekingen. Annuleer of verplaats die eerst.',
      booking_count: 3,
    });
    expect(tripDeleteMock).not.toHaveBeenCalled();
  });

  it('counts only bookings that are not cancelled', async () => {
    await callDelete();

    expect(bookingFilters).toContainEqual(['eq', 'trip_id', TRIP_ID]);
    expect(bookingFilters).toContainEqual(['neq', 'booking_status', 'cancelled']);
  });

  it('deletes a trip without active bookings', async () => {
    const response = await callDelete();

    expect(response.status).toBe(200);
    expect(tripDeleteMock).toHaveBeenCalledWith('id', TRIP_ID);
  });

  it('answers 403 FORBIDDEN for a trip of another organization', async () => {
    assertTripOwnershipMock.mockRejectedValue(new TripNotFoundOrForbidden());

    const response = await callDelete();

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ code: 'FORBIDDEN', error: 'Geen toegang.' });
    expect(tripDeleteMock).not.toHaveBeenCalled();
  });
});
