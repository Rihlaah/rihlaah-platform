import { describe, expect, it } from 'vitest';

import {
  buildPartialRoomMessage,
  buildPartialRoomTitle,
  parsePartialRoomTitle,
  parseRoomTypeFromTitle,
} from '@/lib/services/booking/partial-room-rule';
import { findStayGaps, hasUnassignedUpgrades } from '@/lib/services/booking/partial-room-stays';

import type { StayOccupant } from '@/lib/services/booking/partial-room-stays';

const TRIPLE = '3-persoons';
const THREE = 3;
const TITLE = 'Niet volledig gevulde 3-persoonskamer in The Address';

const hotel = (id: string, name: string, city: string, upgradeOf: string | null = null) => ({
  id,
  hotel_name: name,
  city,
  upgrade_of_id: upgradeOf,
});
const HOTELS = [
  hotel('medina', 'Pullman', 'Medina'),
  hotel('voco', 'VOCO', 'Mekka'),
  hotel('address', 'The Address', 'Mekka', 'voco'),
];
const CAPACITIES = HOTELS.map((row) => ({
  accommodation_id: row.id,
  room_type: TRIPLE,
  places: THREE,
}));
const family = ['Yusuf', 'Fatima', 'Adam'].map((name) => ({ id: name, name, roomType: TRIPLE }));

const gapsFor = (holdings: Record<string, string>, occupants: StayOccupant[] = family) =>
  findStayGaps({
    hotels: HOTELS,
    capacities: CAPACITIES,
    occupants,
    upgradeHotelOf: new Map(Object.entries(holdings)),
  }).gaps.map(({ hotelName, remainder }) => [hotelName, remainder]);

describe('partial rooms of a booking split over two hotels (card #804)', () => {
  it('finds one gap per hotel and none where the family fills the room', () => {
    expect(gapsFor({ Yusuf: 'address' })).toEqual([
      ['VOCO', 2],
      ['The Address', 1],
    ]);
  });

  it('finds none when the whole booking moves to the upgrade hotel', () => {
    expect(gapsFor({ Yusuf: 'address', Fatima: 'address', Adam: 'address' })).toEqual([]);
  });

  it('leaves persons without a bed out of the count', () => {
    const baby = { id: 'Noor', name: 'Noor', roomType: null };

    expect(gapsFor({}, [...family, baby])).toEqual([]);
  });

  it('uses the standard capacity for a hotel without its own row of the type', () => {
    const findings = findStayGaps({
      hotels: HOTELS,
      capacities: CAPACITIES.filter((row) => row.accommodation_id !== 'address'),
      occupants: family,
      upgradeHotelOf: new Map([['Yusuf', 'address']]),
    });

    expect(findings.gaps.map((gap) => gap.hotelName)).toEqual(['VOCO', 'The Address']);
    expect(findings.unknownRoomTypes).toEqual([]);
  });

  it('names the hotel in the title and the message, and reads both title forms', () => {
    expect(buildPartialRoomTitle(TRIPLE, 'The Address')).toBe(TITLE);
    expect(parsePartialRoomTitle(TITLE)).toEqual({ roomType: TRIPLE, hotelName: 'The Address' });
    expect(parseRoomTypeFromTitle(TITLE)).toBe(TRIPLE);
    expect(parsePartialRoomTitle(buildPartialRoomTitle(TRIPLE))).toEqual({
      roomType: TRIPLE,
      hotelName: null,
    });
    expect(
      buildPartialRoomMessage({
        bookingNumber: 'BK-1',
        gap: {
          roomType: TRIPLE,
          remainder: 1,
          places: THREE,
          names: ['Yusuf'],
          hotelName: 'The Address',
          city: 'Mekka',
        },
        mainBookerName: 'Yusuf',
        deadline: null,
      }),
    ).toContain(
      'een 3-persoonskamer in The Address (Mekka) die niet volledig gevuld is: 1 van de 3',
    );
  });
});

describe('unassigned hotel upgrades of a booking', () => {
  const selection = [
    { extra_code: 'UP', category: 'hotel_upgrade', trip_accommodation_id: 'address', quantity: 2 },
    { extra_code: 'BAG', category: 'baggage', quantity: 1 },
  ];
  const holding = (quantity: number) => [
    { booking_pilgrim_id: 'Yusuf', extra_code: 'UP', quantity },
  ];

  it.each([
    [1, true],
    [2, false],
  ])('with %i of 2 assigned: %s', (quantity, unassigned) => {
    expect(hasUnassignedUpgrades(selection, holding(quantity))).toBe(unassigned);
  });
});
