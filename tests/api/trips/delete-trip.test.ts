import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuard from '@/lib/services/trip/trip-auth-guard';

// Card #506: a trip with any booking (cancelled included) is never deleted.

const TRIP_ID = 'trip-uuid-1';

const assertTripOwnershipMock = vi.fn();
// Card #703: the answer follows the language of the request; these cases run in Dutch.
const requestLocaleMock = vi.hoisted(() => vi.fn(async () => 'nl'));
vi.mock('@/lib/i18n/server/request-app-locale', () => ({
  resolveRequestAppLocale: requestLocaleMock,
}));

vi.mock('@/lib/services/trip/trip-auth-guard', async () => ({
  ...(await vi.importActual<typeof TripAuthGuard>('@/lib/services/trip/trip-auth-guard')),
  assertTripOwnership: assertTripOwnershipMock,
}));

vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: vi.fn() }));

let activeBookingCount = 0;
let tripDeleteError: { code: string; message: string } | null = null;
const bookingFilters: Array<[string, string, unknown]> = [];
const tripDeleteMock = vi.fn();

function makeBookingsQuery() {
  const chain = {
    eq: (column: string, value: unknown) => (bookingFilters.push(['eq', column, value]), chain),
    then: (resolve: (value: unknown) => unknown) =>
      resolve({ count: activeBookingCount, error: null }),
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
                return Promise.resolve({ error: tripDeleteError });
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

const REFUSAL_SUFFIX =
  ' en kan daarom niet worden verwijderd. Een reis kan alleen worden verwijderd als er geen boekingen aan gekoppeld zijn, ook geannuleerde boekingen tellen mee, omdat boekingen en facturen bewaard moeten blijven.';

beforeEach(() => {
  assertTripOwnershipMock.mockReset().mockResolvedValue({ organizationId: 'org-1' });
  tripDeleteMock.mockReset();
  bookingFilters.length = 0;
  activeBookingCount = 0;
  tripDeleteError = null;
});

describe('DELETE /api/trips/[tripId]', () => {
  it('refuses with 409 TRIP_HAS_BOOKINGS and the count when bookings remain', async () => {
    activeBookingCount = 3;

    const response = await callDelete();

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      code: 'TRIP_HAS_BOOKINGS',
      error: `Deze reis heeft 3 boekingen${REFUSAL_SUFFIX}`,
      booking_count: 3,
    });
    expect(tripDeleteMock).not.toHaveBeenCalled();
  });

  it('uses the singular form for exactly one booking', async () => {
    activeBookingCount = 1;

    const body = await (await callDelete()).json();

    expect(body.error).toBe(`Deze reis heeft 1 boeking${REFUSAL_SUFFIX}`);
    expect(body.booking_count).toBe(1);
  });

  it('answers in the language of the request', async () => {
    activeBookingCount = 2;
    requestLocaleMock.mockResolvedValueOnce('en');

    const body = await (await callDelete()).json();

    expect(body.code).toBe('TRIP_HAS_BOOKINGS');
    expect(body.error).toMatch(/^This trip has 2 bookings and therefore cannot be deleted\./);
  });

  it('counts all bookings of the trip, cancelled included', async () => {
    await callDelete();

    expect(bookingFilters).toEqual([['eq', 'trip_id', TRIP_ID]]);
  });

  it('maps a foreign key violation on delete to 409 TRIP_HAS_BOOKINGS', async () => {
    tripDeleteError = { code: '23503', message: 'violates foreign key' };
    const response = await callDelete();

    expect(response.status).toBe(409);
    expect((await response.json()).code).toBe('TRIP_HAS_BOOKINGS');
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
