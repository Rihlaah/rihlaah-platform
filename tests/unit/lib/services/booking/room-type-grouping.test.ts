import { describe, expect, it } from 'vitest';

import {
  calculateDurationDays,
  groupRoomTypes,
  type RoomTypeRecord,
} from '@/lib/services/booking/room-type-grouping';

// Moved out of PublicBookingPage.tsx unchanged (card #756): one offered entry
// per room type name, the first row's id, sorted by name.

function room(overrides: Partial<RoomTypeRecord>): RoomTypeRecord {
  return {
    id: 'r1',
    room_type: 'Double',
    price_per_person: 1000,
    is_bookable: true,
    accommodation_id: 'a1',
    ...overrides,
  };
}

describe('groupRoomTypes', () => {
  it('offers one entry per room type name with the first id, sorted by name', () => {
    const grouped = groupRoomTypes({
      roomTypesData: [
        room({ id: 'q-mecca', room_type: 'Quad', places: 4, price_per_person: 800 }),
        room({ id: 'd-mecca', room_type: 'Double', places: 2 }),
        room({ id: 'd-medina', room_type: 'Double', accommodation_id: 'a2' }),
      ],
      tripRoomtypesConfig: [{ name: 'Double', image_url: 'https://img.test/d.jpg' }],
      orgRoomtypesConfig: null,
      defaultRoomConfig: null,
    });

    expect(grouped.map((entry) => [entry.id, entry.room_type, entry.places])).toEqual([
      ['d-mecca', 'Double', 2],
      ['q-mecca', 'Quad', 4],
    ]);
    expect(grouped[0].image_url).toBe('https://img.test/d.jpg');
    expect(grouped[1].image_url).toBeNull();
  });

  it('leaves out a name whose rows are all unbookable and answers [] without rows', () => {
    expect(
      groupRoomTypes({
        roomTypesData: [room({ is_bookable: false })],
        tripRoomtypesConfig: null,
        orgRoomtypesConfig: null,
        defaultRoomConfig: null,
      }),
    ).toEqual([]);
    expect(
      groupRoomTypes({
        roomTypesData: null,
        tripRoomtypesConfig: null,
        orgRoomtypesConfig: null,
        defaultRoomConfig: null,
      }),
    ).toEqual([]);
  });
});

describe('calculateDurationDays', () => {
  it('counts both the first and the last day', () => {
    expect(calculateDurationDays('2027-03-01', '2027-03-15')).toBe(15);
  });
});
