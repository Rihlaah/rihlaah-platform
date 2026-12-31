import { describe, expect, it } from 'vitest';

import { roomChoicePersons } from '@/lib/services/booking/room-choices-view';
import {
  roomsWithLinkState,
  showsRoomsPart,
  unchosenWithLinkState,
  unlinkedPersonIds,
} from '@/lib/services/booking/room-links-view';

// Card #867: which booked rooms of a booking stay close to the others.

const DOUBLE = '2-persoons';

const rooms = [
  { room_type: DOUBLE, room_number: 1, places: 2, display_number: 1 },
  { room_type: DOUBLE, room_number: 2, places: 2, display_number: 2 },
];

function pilgrim(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    first_name: id,
    last_name: null,
    type: 'dependent',
    person_type_label: 'Volwassenen',
    preferred_roomtype: DOUBLE as string | null,
    preferred_room_number: null as number | null,
    ...overrides,
  };
}

function view(pilgrims: ReturnType<typeof pilgrim>[]) {
  const persons = roomChoicePersons(pilgrims, null, rooms);
  const unlinked = unlinkedPersonIds(pilgrims);
  return { persons, unlinked };
}

describe('the rooms of the link block', () => {
  it('lists each booked room with the persons who have a bed in it', () => {
    const { persons, unlinked } = view([
      pilgrim('p1', { preferred_room_number: 1 }),
      pilgrim('p2', { preferred_room_number: 2 }),
      pilgrim('p3', { preferred_room_number: 1, person_type_label: "Baby's" }),
    ]);

    const states = roomsWithLinkState(rooms, persons, unlinked);

    expect(states.map((state) => state.room.display_number)).toEqual([1, 2]);
    expect(states.map((state) => state.personIds)).toEqual([['p1'], ['p2']]);
  });

  it('is unlinked when at least one person with a bed in it is flagged', () => {
    const { persons, unlinked } = view([
      pilgrim('p1', { preferred_room_number: 1 }),
      pilgrim('p2', { preferred_room_number: 1, room_unlinked: true }),
      pilgrim('p3', { preferred_room_number: 2 }),
    ]);

    const states = roomsWithLinkState(rooms, persons, unlinked);

    expect(states.map((state) => state.unlinked)).toEqual([true, false]);
  });

  it('ignores the flag of a person without a bed', () => {
    const { persons, unlinked } = view([
      pilgrim('p1', { preferred_room_number: 1 }),
      pilgrim('p2', {
        preferred_room_number: 1,
        person_type_label: "Baby's",
        room_unlinked: true,
      }),
    ]);

    expect(roomsWithLinkState(rooms, persons, unlinked)[0].unlinked).toBe(false);
  });

  it('lists the persons with a bed and no room choice on their own', () => {
    const { persons, unlinked } = view([
      pilgrim('p1', { preferred_room_number: 1 }),
      pilgrim('p2', { room_unlinked: true }),
      pilgrim('p3'),
      pilgrim('p4', { person_type_label: "Baby's" }),
    ]);

    const states = unchosenWithLinkState(persons, unlinked);

    expect(states.map((state) => [state.person.id, state.unlinked])).toEqual([
      ['p2', true],
      ['p3', false],
    ]);
  });

  it('reads no flags from a backend that sends none', () => {
    expect(unlinkedPersonIds([pilgrim('p1')])).toEqual(new Set());
  });
});

describe('the rooms part', () => {
  it.each([
    ['one room and no links', 1, 0, false],
    ['one room and a linked booking', 1, 1, true],
    ['several rooms', 2, 0, true],
    ['no booked rooms but a linked booking', 0, 1, true],
    ['no booked rooms and no links', 0, 0, false],
  ])('%s', (_name, roomCount, linkedCount, shown) => {
    expect(showsRoomsPart(roomCount, linkedCount)).toBe(shown);
  });
});
