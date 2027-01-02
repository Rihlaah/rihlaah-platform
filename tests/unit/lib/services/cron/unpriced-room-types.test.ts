import { describe, expect, it } from 'vitest';

import {
  type PricedRoomRecord,
  roomTypesToAlert,
  type TripInfo,
  type UnpricedRoomRecord,
} from '@/lib/services/cron/unpriced-room-types';

const trip = (id: string, overrides: Partial<TripInfo> = {}): TripInfo => ({
  id,
  trip_name: `Reis ${id}`,
  organization_id: 'org',
  status: 'planned',
  type: 'umrah',
  ...overrides,
});

interface HotelOptions {
  upgradeOf?: string;
  price?: number | null;
}

const unpriced = (
  trips: TripInfo,
  roomType: string,
  { upgradeOf, price = null }: HotelOptions = {},
): UnpricedRoomRecord => ({
  room_type: roomType,
  count: 1,
  price_per_person: price,
  trip_accommodations: { trip_id: trips.id, upgrade_of_id: upgradeOf ?? null, trips },
});

const priced = (
  tripId: string,
  roomType: string,
  { upgradeOf, price = 500 }: HotelOptions = {},
): PricedRoomRecord => ({
  room_type: roomType,
  price_per_person: price,
  trip_accommodations: { trip_id: tripId, upgrade_of_id: upgradeOf ?? null },
});

const pairs = (rooms: UnpricedRoomRecord[], pricedRooms: PricedRoomRecord[] = []) =>
  roomTypesToAlert(rooms, pricedRooms).map((alert) => [alert.trip.id, alert.roomType]);

describe('roomTypesToAlert (card #871)', () => {
  const umrah = trip('a');

  it('stays quiet when another standard hotel of the trip has a price', () => {
    expect(pairs([unpriced(umrah, '2-persoons')], [priced('a', '2-persoons')])).toEqual([]);
  });

  it('alerts once when no standard hotel of the trip has a price', () => {
    const rooms = [unpriced(umrah, '2-persoons'), unpriced(umrah, '2-persoons')];

    expect(pairs(rooms)).toEqual([['a', '2-persoons']]);
  });

  it('ignores the price of an upgrade hotel', () => {
    const pricedRooms = [priced('a', '2-persoons', { upgradeOf: 'standard' })];

    expect(pairs([unpriced(umrah, '2-persoons')], pricedRooms)).toEqual([['a', '2-persoons']]);
  });

  it('stays quiet about a room type that is unpriced on an upgrade hotel only', () => {
    expect(pairs([unpriced(umrah, '2-persoons', { upgradeOf: 'standard' })])).toEqual([]);
  });

  it('treats price 0 as no price', () => {
    const rooms = [unpriced(umrah, '2-persoons', { price: 0 })];

    expect(pairs(rooms, [priced('a', '2-persoons', { price: 0 })])).toEqual([['a', '2-persoons']]);
  });

  it('alerts each unpriced room type of a trip on its own', () => {
    const rooms = [unpriced(umrah, '2-persoons'), unpriced(umrah, '4-persoons')];

    expect(pairs(rooms, [priced('a', '4-persoons')])).toEqual([['a', '2-persoons']]);
  });

  it('keeps two trips with the same room type apart', () => {
    const rooms = [unpriced(umrah, '2-persoons'), unpriced(trip('b'), '2-persoons')];

    expect(pairs(rooms, [priced('a', '2-persoons')])).toEqual([['b', '2-persoons']]);
  });

  it.each([{ type: 'hajj' }, { status: 'archived' }, { status: 'cancelled' }])(
    'stays quiet about a trip with %o',
    (overrides) => {
      expect(pairs([unpriced(trip('a', overrides), '2-persoons')])).toEqual([]);
    },
  );
});
