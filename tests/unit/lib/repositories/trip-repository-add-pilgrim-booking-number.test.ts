import { beforeEach, describe, expect, it, vi } from 'vitest';

// tripService.addPilgrimToTrip() must store the pilgrim's booking number on
// the new trip_pilgrims row: the guide app links co-bookers through it
// (card #561), and a NULL there showed "Geen relaties gevonden".

const ORG_ID = '00000000-0000-0000-0000-0000000000aa';
const TRIP_ID = '00000000-0000-0000-0000-00000000aaaa';
const PILGRIM_ID = '00000000-0000-0000-0000-00000000bbbb';

let insertedPayload: Record<string, unknown> | null = null;
let foundBookingNumber: string | null = null;
const findTripBookingNumberMock = vi.fn(async () => foundBookingNumber);

function makeTripsChain() {
  return {
    select: () => ({
      eq: () => ({ single: async () => ({ data: { organization_id: ORG_ID }, error: null }) }),
    }),
  };
}

function makeTripPilgrimsChain() {
  return {
    insert: (payload: Record<string, unknown>) => {
      insertedPayload = payload;
      return {
        select: () => ({
          single: async () => ({ data: { id: 'link-1', ...payload }, error: null }),
        }),
      };
    },
  };
}

function makePilgrimsChain() {
  return {
    select: () => ({ eq: () => ({ single: async () => ({ data: null, error: null }) }) }),
  };
}

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      if (table === 'trips') {
        return makeTripsChain();
      }
      if (table === 'trip_pilgrims') {
        return makeTripPilgrimsChain();
      }
      if (table === 'pilgrims') {
        return makePilgrimsChain();
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  },
}));

vi.mock('@/lib/services/trip/trip-booking-number', () => ({
  findTripBookingNumber: (...args: unknown[]) => findTripBookingNumberMock(...(args as [])),
}));

beforeEach(() => {
  insertedPayload = null;
  foundBookingNumber = null;
  findTripBookingNumberMock.mockClear();
});

describe('tripService.addPilgrimToTrip', () => {
  it('stores the booking number of the pilgrim on the trip', async () => {
    foundBookingNumber = 'umrah-2026625';
    const { tripService } = await import('@/lib/repositories/trip-repository');

    await tripService.addPilgrimToTrip(TRIP_ID, PILGRIM_ID);

    expect(findTripBookingNumberMock).toHaveBeenCalledWith(expect.anything(), TRIP_ID, PILGRIM_ID);
    expect(insertedPayload).toEqual({
      trip_id: TRIP_ID,
      pilgrim_id: PILGRIM_ID,
      booking_number: 'umrah-2026625',
    });
  });

  it('stores no booking number when the pilgrim has no booking on the trip', async () => {
    const { tripService } = await import('@/lib/repositories/trip-repository');

    await tripService.addPilgrimToTrip(TRIP_ID, PILGRIM_ID);

    expect(insertedPayload?.booking_number).toBeNull();
  });
});
