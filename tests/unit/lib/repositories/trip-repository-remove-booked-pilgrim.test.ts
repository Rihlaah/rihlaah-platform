import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #636: a pilgrim that belongs to a booking only leaves a trip through a
// booking change; the guard runs before any room/group/trip_pilgrims delete.

const TRIP_ID = 'trip-1';
const PILGRIM_ID = 'pilgrim-1';

let tripPilgrimRow: Record<string, unknown> | null = null;
let deleteError: { message: string } | null = null;
const deletedTables: string[] = [];
const removeFromRoomsMock = vi.fn();

function makeChain(result: () => unknown) {
  const chain = {
    eq: () => chain,
    in: () => chain,
    single: () => Promise.resolve({ data: result(), error: null }),
    maybeSingle: () => Promise.resolve({ data: result(), error: null }),
    then: (resolve: (value: unknown) => unknown) =>
      Promise.resolve({ data: [], error: deleteError }).then(resolve),
  };
  return chain;
}

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    from: (table: string) => ({
      select: () =>
        makeChain(() =>
          table === 'trips'
            ? { id: TRIP_ID, status: 'planned', end_date: '2099-12-31' }
            : tripPilgrimRow,
        ),
      delete: () => {
        deletedTables.push(table);
        return makeChain(() => null);
      },
    }),
  },
}));

vi.mock('@/lib/repositories/room-repository', () => ({
  roomAssignmentService: { removePilgrimFromAllRooms: removeFromRoomsMock },
}));

const { tripService } = await import('@/lib/repositories/trip-repository');

beforeEach(() => {
  tripPilgrimRow = null;
  deleteError = null;
  deletedTables.length = 0;
  removeFromRoomsMock.mockReset();
});

describe('tripService.removePilgrimFromTrip booking guard', () => {
  it('refuses a booked pilgrim before removing rooms, groups or the trip row', async () => {
    tripPilgrimRow = { booking_pilgrim_id: 'bp-1', booking_number: 'RIH-1001' };

    await expect(tripService.removePilgrimFromTrip(TRIP_ID, PILGRIM_ID)).rejects.toMatchObject({
      name: 'TripPilgrimBookedError',
      code: 'TRIP_PILGRIM_BOOKED',
      message: 'Deze pelgrim hoort bij boeking RIH-1001 — wijzig de boeking',
    });
    expect(removeFromRoomsMock).not.toHaveBeenCalled();
    expect(deletedTables).toEqual([]);
  });

  it('removes a pilgrim without a booking as before', async () => {
    tripPilgrimRow = { booking_pilgrim_id: null, booking_number: null };

    await expect(tripService.removePilgrimFromTrip(TRIP_ID, PILGRIM_ID)).resolves.toBe(true);

    expect(removeFromRoomsMock).toHaveBeenCalledWith(PILGRIM_ID);
    expect(deletedTables).toContain('trip_pilgrims');
  });

  it('treats a backend without the booking_pilgrim_id column as not booked', async () => {
    tripPilgrimRow = { trip_id: TRIP_ID, pilgrim_id: PILGRIM_ID };

    await expect(tripService.removePilgrimFromTrip(TRIP_ID, PILGRIM_ID)).resolves.toBe(true);
  });

  it('maps the database TRIP_PILGRIM_BOOKED error to TripPilgrimBookedError', async () => {
    tripPilgrimRow = { booking_pilgrim_id: null };
    deleteError = { message: 'TRIP_PILGRIM_BOOKED: row is linked to a booking' };

    await expect(tripService.removePilgrimFromTrip(TRIP_ID, PILGRIM_ID)).rejects.toMatchObject({
      name: 'TripPilgrimBookedError',
      message: 'Deze pelgrim hoort bij een boeking — wijzig de boeking',
    });
  });

  // Card #773: a traveller of a converted hajj registration leaves through the hajj function only.
  it('refuses a hajj traveller before removing rooms, groups or the trip row', async () => {
    tripPilgrimRow = { booking_pilgrim_id: null, hajj_registration_id: 'reg-1' };

    await expect(tripService.removePilgrimFromTrip(TRIP_ID, PILGRIM_ID)).rejects.toMatchObject({
      name: 'TripPilgrimHajjError',
      code: 'HAJJ_PILGRIM_REMOVE_VIA_RPC',
      message:
        'Deze pelgrim komt uit een hadjaanmelding en kan alleen via de hadjmodule worden verwijderd. Ververs de pagina en probeer het opnieuw.',
    });
    expect(removeFromRoomsMock).not.toHaveBeenCalled();
    expect(deletedTables).toEqual([]);
  });

  it('maps the database HAJJ_PILGRIM_REMOVE_VIA_RPC error to TripPilgrimHajjError', async () => {
    tripPilgrimRow = { booking_pilgrim_id: null };
    deleteError = { message: 'HAJJ_PILGRIM_REMOVE_VIA_RPC' };

    await expect(tripService.removePilgrimFromTrip(TRIP_ID, PILGRIM_ID)).rejects.toMatchObject({
      name: 'TripPilgrimHajjError',
    });
  });
});
