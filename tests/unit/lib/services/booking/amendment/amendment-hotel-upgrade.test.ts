import { describe, expect, it } from 'vitest';

import {
  oncePerType,
  releasedRooms,
  stayUpgradeOverflow,
} from '@/lib/booking-amendment/upgrade-rules';
import { priceAmendment } from '@/lib/services/booking/amendment/amendment-pricer';

import { booking, changes, person, tripOffer } from './amendment-fixtures';

// Card #804: a hotel upgrade in "Boeking wijzigen".

const PRICE = 600;
const UPGRADE = {
  code: 'UP',
  name: 'Hotel-upgrade The Address',
  price_type: 'per_person',
  unit_price: PRICE,
  max_per_person: 1,
  upgrade: {
    hotel_id: 'address',
    hotel_name: 'The Address',
    standard_hotel_id: 'voco',
    city: 'Mekka',
  },
};
const offer = tripOffer('T1', { extras: [UPGRADE] });
const yusuf = person(1, ['Yusuf', 'A'], { type: 'main', email: 'y@example.com' });
const noor = person(2, ['Noor', 'A'], { person_type_label: "Baby's" });

const give = (id: string, quantity: number) => ({
  booking_pilgrim_id: id,
  extra_code: 'UP',
  quantity,
});

function price(extrasChanges: unknown[]) {
  return priceAmendment(
    booking({ persons: [yusuf, noor] }),
    changes({ extras_changes: extrasChanges }, { currentTrip: offer }),
  );
}

describe('adding a hotel upgrade', () => {
  it('charges it and records which hotel it is', () => {
    const pricing = price([give(yusuf.id, 1)]);

    expect(pricing.extrasSelection).toEqual([
      expect.objectContaining({
        extra_code: 'UP',
        category: 'hotel_upgrade',
        trip_accommodation_id: 'address',
        total_price: PRICE,
      }),
    ]);
    expect(pricing.errors.map((issue) => issue.code)).not.toContain('HOTEL_UPGRADE_NEEDS_BED');
  });

  it('refuses a person without a bed', () => {
    expect(price([give(noor.id, 1)]).errors).toContainEqual({
      code: 'HOTEL_UPGRADE_NEEDS_BED',
      persons: ['Noor A'],
    });
  });

  it('counts the upgrades of one stay over its hotels', () => {
    const other = { ...UPGRADE, code: 'UP2', upgrade: { ...UPGRADE.upgrade, hotel_id: 'other' } };

    expect(
      stayUpgradeOverflow(
        [UPGRADE, other],
        [
          { code: 'UP', quantity: 1 },
          { code: 'UP2', quantity: 1 },
        ],
        1,
      ),
    ).toEqual(['Hotel-upgrade The Address']);
  });
});

describe('the room that an upgrade releases', () => {
  const persons = [
    { key: 'a', name: 'Fatima', assignedHotelIds: ['voco', 'medina'] },
    { key: 'b', name: 'Adam', assignedHotelIds: ['medina'] },
  ];

  it('names the city of a person who sleeps in that stay', () => {
    expect(releasedRooms({ persons, offers: [UPGRADE], before: () => 0, after: () => 1 })).toEqual([
      { name: 'Fatima', city: 'Mekka' },
    ]);
  });

  it('keeps the room of a person who already sleeps in the new booked hotel', () => {
    const elsewhere = [{ key: 'a', name: 'Fatima', assignedHotelIds: [UPGRADE.upgrade.hotel_id] }];

    expect(
      releasedRooms({ persons: elsewhere, offers: [UPGRADE], before: () => 0, after: () => 1 }),
    ).toEqual([]);
  });

  it('keeps the room in the standard hotel when the upgrade is removed again', () => {
    expect(releasedRooms({ persons, offers: [UPGRADE], before: () => 1, after: () => 0 })).toEqual(
      [],
    );
  });

  it('releases nothing without a change', () => {
    expect(releasedRooms({ persons, offers: [UPGRADE], before: () => 1, after: () => 1 })).toEqual(
      [],
    );
  });
});

describe('room types of a trip with an upgrade hotel', () => {
  it('lists each type once, keeping the booked one', () => {
    const rows = [
      { id: 'medina-3', room_type: '3-persoons' },
      { id: 'voco-3', room_type: '3-persoons' },
      { id: 'voco-2', room_type: '2-persoons' },
    ];

    expect(oncePerType(rows, new Set(['voco-3'])).map((row) => row.id)).toEqual([
      'voco-3',
      'voco-2',
    ]);
  });
});
