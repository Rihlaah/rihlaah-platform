// @vitest-environment node
/* eslint-disable no-magic-numbers -- room prices are the fixtures */
import { describe, expect, it, vi } from 'vitest';

import { priceAmendment } from '@/lib/services/booking/amendment/amendment-pricer';

import {
  createFakeDb,
  type FakeDb,
  fakeSupabaseClient,
} from '../../../../../api/sites/fake-site-db';
import { booking, changes, IDS, newAdult, person, room, tripOffer } from './amendment-fixtures';

import type { RoomTypeOffer } from '@/lib/services/booking/amendment/amendment-types';

// Card #839: only bookable room types with a price are offered, as on the booking page.

const mocks = vi.hoisted(() => ({ db: null as FakeDb | null }));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));
vi.mock('@/lib/repositories/person-type-settings-repository', () => ({
  fetchPersonTypesForTrip: async () => [],
}));

const { loadTripOffer } = await import('@/lib/services/booking/amendment/amendment-trip-loader');

const TRIP_ROW = {
  id: IDS.trip1,
  trip_name: 'Reis',
  start_date: null,
  end_date: null,
  status: null,
  organization_id: IDS.org,
};

function roomRow(id: string, hotel: string, price: number | null, isBookable = true) {
  return {
    id,
    accommodation_id: hotel,
    room_type: '2-persoonskamer',
    price_per_person: price,
    is_bookable: isBookable,
  };
}

async function offeredIds(rows: ReturnType<typeof roomRow>[]) {
  mocks.db = createFakeDb({
    trip_accommodations: [
      { id: 'mekka', trip_id: IDS.trip1 },
      { id: 'medina', trip_id: IDS.trip1 },
      { id: 'upgrade', trip_id: IDS.trip1, upgrade_of_id: 'mekka' },
    ],
    room_type_counts: rows,
    trip_booking_settings: [],
    organization_booking_settings: [],
  });
  return (await loadTripOffer(TRIP_ROW)).roomTypes.map((roomType) => roomType.id);
}

describe('the room types of a trip', () => {
  it('leaves out rows without a price', async () => {
    expect(
      await offeredIds([
        roomRow('empty', 'mekka', null),
        roomRow('zero', 'mekka', 0),
        roomRow('priced', 'medina', 1600),
      ]),
    ).toEqual(['priced']);
  });

  it('leaves out rows that are not bookable', async () => {
    expect(
      await offeredIds([roomRow('off', 'mekka', 1500, false), roomRow('on', 'medina', 1600)]),
    ).toEqual(['on']);
  });

  it('never offers the row of an upgrade hotel instead of an unpriced standard row', async () => {
    expect(
      await offeredIds([roomRow('standard', 'mekka', null), roomRow('better', 'upgrade', 2000)]),
    ).toEqual([]);
  });
});

describe('a booked room type that is no longer offered', () => {
  const main = person(1, ['Badr', 'A'], {
    type: 'main',
    email: 'badr@example.com',
    preferred_roomtype: '2-persoonskamer',
  });
  const base = booking({
    totalAmount: 1500,
    persons: [main],
    roomSelection: [room(IDS.t1.two, '2-persoonskamer', 1, 1500)],
  });
  const without = (id: string): RoomTypeOffer[] =>
    tripOffer('T1').roomTypes.filter((roomType) => roomType.id !== id);
  const currentTrip = { ...tripOffer('T1'), roomTypes: without(IDS.t1.two) };
  const add = [newAdult('n1', ['Khadija', 'A'])];
  const priceWithNewRoom = (roomTypeCountId: string) =>
    priceAmendment(
      base,
      changes(
        { add, room_changes: [{ client_ref: 'n1', room_type_count_id: roomTypeCountId }] },
        { currentTrip },
      ),
    );

  it('stays with the person who has it, at the price of the booking', () => {
    const pricing = priceWithNewRoom(IDS.t1.three);

    expect(pricing.errors).toEqual([]);
    expect(pricing.persons[0].room).toMatchObject({
      roomTypeCountId: IDS.t1.two,
      unitPrice: 1500,
      source: 'booking',
    });
  });

  it('is refused for a new person', () => {
    expect(priceWithNewRoom(IDS.t1.two).errors).toContainEqual({
      code: 'ROOM_TYPE_NOT_IN_TRIP',
      persons: ['Khadija A'],
    });
  });

  it('is not suggested on a trip without a priced room type of that name', () => {
    const targetTrip = {
      ...tripOffer('T2'),
      roomTypes: tripOffer('T2').roomTypes.filter((roomType) => roomType.id !== IDS.t2.two),
    };
    const pricing = priceAmendment(
      base,
      changes({ trip_change: { to_trip_id: IDS.trip2 } }, { targetTrip }),
    );

    expect(pricing.roomTypeSuggestions).toEqual([
      { booking_pilgrim_id: main.id, room_type_count_id: null },
    ]);
  });
});
