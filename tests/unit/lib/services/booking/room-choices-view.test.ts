import { describe, expect, it } from 'vitest';

import {
  changedRoomChoices,
  personsInRoom,
  personsWithoutChoice,
  roomChoicePersons,
  roomOptionsFor,
} from '@/lib/services/booking/room-choices-view';

// Card #865: who shares which booked room on the booking page.

const DOUBLE = '2-persoons';
const QUAD = '4-persoons';
const QUAD_PLACES = 4;
const GONE_NUMBER = 7;
const QUAD_DISPLAY_NUMBER = 3;

const ROOMS = [
  { room_type: DOUBLE, room_number: 1, places: 2, display_number: 1 },
  { room_type: DOUBLE, room_number: 2, places: 2, display_number: 2 },
  { room_type: QUAD, room_number: 1, places: QUAD_PLACES, display_number: 3 },
];

function pilgrim(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    first_name: id,
    last_name: 'Test',
    type: 'dependent',
    person_type_label: 'Volwassenen',
    preferred_roomtype: DOUBLE,
    preferred_room_number: null as number | null,
    ...overrides,
  };
}

const PILGRIMS = [
  pilgrim('a', { type: 'main', preferred_room_number: 1 }),
  pilgrim('b', { preferred_room_number: 1 }),
  pilgrim('c'),
  pilgrim('d', { preferred_roomtype: QUAD, preferred_room_number: 1 }),
  pilgrim('baby', { person_type_label: "Baby's", preferred_roomtype: null }),
];

const persons = roomChoicePersons(PILGRIMS, null, ROOMS);
const byId = (id: string) => persons.find((person) => person.id === id)!;
const board = { rooms: ROOMS, persons, draft: {} };
const numbersFor = (id: string, draft = {}) =>
  roomOptionsFor({ ...board, draft }, byId(id)).map((room) => room.display_number);

describe('roomChoicePersons', () => {
  it('names each person and tells who has a bed', () => {
    expect(byId('a')).toMatchObject({ name: 'a Test', isMain: true, hasBed: true, savedNumber: 1 });
    expect(byId('baby').hasBed).toBe(false);
  });

  it('follows room_places of the backend over the person type', () => {
    const [person] = roomChoicePersons([pilgrim('a', { room_places: 0 })], null, ROOMS);

    expect(person.hasBed).toBe(false);
  });

  it('leaves placeholder names empty', () => {
    const [person] = roomChoicePersons(
      [pilgrim('a', { first_name: 'Mede-reiziger', last_name: null })],
      null,
      ROOMS,
    );

    expect(person.name).toBe('');
  });

  it('ignores a number that is not a booked room of the person', () => {
    const [person] = roomChoicePersons(
      [pilgrim('a', { preferred_room_number: GONE_NUMBER })],
      null,
      ROOMS,
    );

    expect(person.savedNumber).toBeNull();
  });
});

describe('the persons of a room', () => {
  it('groups by the saved choice', () => {
    expect(personsInRoom(persons, ROOMS[0]).map((person) => person.id)).toEqual(['a', 'b']);
    expect(personsInRoom(persons, ROOMS[2]).map((person) => person.id)).toEqual(['d']);
  });

  it('lists the persons with a bed that still have to choose', () => {
    expect(personsWithoutChoice(persons).map((person) => person.id)).toEqual(['c']);
  });
});

describe('roomOptionsFor', () => {
  it('offers the rooms of the own type with a free place', () => {
    expect(numbersFor('c')).toEqual([2]);
    expect(numbersFor('d')).toEqual([QUAD_DISPLAY_NUMBER]);
  });

  it('keeps the room a person is in, also when it is full', () => {
    expect(numbersFor('a')).toEqual([1, 2]);
  });

  it('frees a place as soon as a choice is taken back', () => {
    expect(numbersFor('c', { a: null })).toEqual([1, 2]);
  });

  it('offers nothing to a person without a room type', () => {
    const [person] = roomChoicePersons([pilgrim('x', { preferred_roomtype: null })], null, ROOMS);

    expect(roomOptionsFor(board, person)).toEqual([]);
  });
});

describe('changedRoomChoices', () => {
  it('sends only the persons whose choice differs from what is saved', () => {
    const draft = { a: 1, b: null, c: 2 };

    expect(changedRoomChoices(persons, draft)).toEqual([
      { booking_pilgrim_id: 'b', room_number: null },
      { booking_pilgrim_id: 'c', room_number: 2 },
    ]);
  });

  it('sends nothing without a change', () => {
    expect(changedRoomChoices(persons, { a: 1, c: null })).toEqual([]);
  });
});
