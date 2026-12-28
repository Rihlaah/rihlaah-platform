/* eslint-disable no-magic-numbers -- room prices are the fixtures */
import { describe, expect, it } from 'vitest';

import {
  remainingPersons,
  roomPriceFor,
  roomTypesFor,
} from '@/lib/booking-amendment/amendment-wizard-persons';

import { adult, context, options, person, ROOMS, run, TRIP2 } from './amendment-wizard-fixtures';

// Card #839: a person keeps the booked room in the list, also when it is no longer offered.

const badr = person(1, ['Badr', 'A'], { type: 'main' });
const all = options({ persons: [badr] });
const base = {
  ...all,
  room_types: all.room_types.filter((roomType) => roomType.id !== ROOMS.t1.two),
};
const addKhadija = {
  type: 'addPerson' as const,
  person: adult(['Khadija', 'A'], 'female', '1990-01-01'),
};

function choices(state: ReturnType<typeof run>, wizard = context(base)) {
  return remainingPersons(state, wizard).map((item) => ({
    person: item,
    roomTypes: roomTypesFor(state, wizard, item),
  }));
}

describe('roomTypesFor', () => {
  it('adds the booked room at the booking price for its person only', () => {
    const state = run(addKhadija);
    const [own, added] = choices(state);
    const booked = own.roomTypes.find((roomType) => roomType.id === ROOMS.t1.two);

    expect(booked?.room_type).toBe('2-persoonskamer');
    expect(roomPriceFor({ state, context: context(base), person: own.person }, booked!)).toBe(1500);
    expect(added.roomTypes).toEqual(base.room_types);
  });

  it('shows the booked room instead of the same type in another hotel', () => {
    const twin = { id: 'other-hotel', room_type: '2-persoonskamer', price_per_person: 1700 };
    const withTwin = { ...base, room_types: [...base.room_types, twin] };
    const [own] = choices(run(), context(withTwin));
    const doubles = own.roomTypes.filter((roomType) => roomType.room_type === twin.room_type);

    expect(doubles.map((roomType) => roomType.id)).toEqual([ROOMS.t1.two]);
  });

  it('offers only the rooms of the new trip on a trip change', () => {
    const target = options({ persons: [badr], offerTrip: TRIP2 });
    const [own] = choices(run({ type: 'selectTrip', tripId: TRIP2 }), context(base, target));

    expect(own.roomTypes).toEqual(target.room_types);
  });
});
