import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MAKKAH, MEDINA, moveByHand, resetWorld, TRIP_ID, world } from './trip-run-world';

/** Card #866: what the dialog says before a run of the whole trip. */

vi.mock('@/lib/supabase/admin', async () => {
  const { supabaseFake } = await import('./trip-run-world');
  return { getSupabaseAdmin: () => supabaseFake };
});

const { fetchTripRunOverview } = await import('@/lib/services/room-assignment/trip-run-overview');

const UPGRADE = 'address';

beforeEach(() => {
  resetWorld([
    { id: 'ahmed', booking: 'B1' },
    { id: 'fatima', booking: 'B1', gender: 'female' },
  ]);
});

describe('fetchTripRunOverview', () => {
  it('lists the hotels in the order of check-in, a hotel without a date last', async () => {
    world.hotels.unshift({ id: 'taif', name: 'Taif', checkIn: null });

    const { hotels, kept } = await fetchTripRunOverview(TRIP_ID);

    expect(hotels.map((hotel) => hotel.hotelName)).toEqual(['Anwar', 'VOCO', 'Taif']);
    expect(kept).toEqual([]);
  });

  it('says which hotel has pilgrims in a room and which has no kamerbeschikbaarheid', async () => {
    moveByHand('ahmed', 'medina-1');
    moveByHand('ahmed', 'mekka-1');
    world.hotels[0].hasAvailability = false;

    const { hotels } = await fetchTripRunOverview(TRIP_ID);

    expect(hotels).toEqual([
      { accommodationId: MEDINA, hotelName: 'Anwar', hasAvailability: true, hasAssignments: true },
      { accommodationId: MAKKAH, hotelName: 'VOCO', hasAvailability: false, hasAssignments: false },
    ]);
  });

  it('names who stays in another hotel than booked, with the room', async () => {
    world.hotels.push({ id: UPGRADE, name: 'Address', checkIn: '2027-05-05', upgradeOf: MAKKAH });
    world.rooms.push({ id: 'address-1', hotel: UPGRADE });
    moveByHand('fatima', 'address-1', true);
    moveByHand('fatima', 'medina-1');

    const { kept } = await fetchTripRunOverview(TRIP_ID);

    expect(kept).toEqual([
      {
        pilgrimId: 'fatima',
        name: 'fatima fatima',
        bookedHotelName: 'VOCO',
        hotelName: 'Address',
        roomNumber: 'address-1',
      },
    ]);
  });
});
