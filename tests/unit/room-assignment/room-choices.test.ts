import { beforeEach, describe, expect, it } from 'vitest';

import { allocate, attachBabiesToBookingRooms } from '@/lib/services/room-assignment/room-matcher';

import {
  LEGACY_ROOM_TYPE_PLACES,
  makeBooking,
  makePilgrim,
  makeRoom,
  makeRooms,
  resetCounters,
} from './fixtures/factories';
import {
  expectAllInvariants,
  expectNoneUnassigned,
  expectPilgrimsInSameRoom,
  pilgrimRoom,
} from './fixtures/invariants';
import { buildScenarioRooms, PILGRIM_IDS, SCENARIO_PILGRIMS } from './fixtures/scenario-rooms-md';

import type { PilgrimForAssignment, RoomDefinition } from '@/lib/services/room-assignment/types';

/** Card #865: pilgrims who chose the same booked room (`roommate_group`) share one hotel room. */

const DOUBLE = '2-persoons';
const TRIPLE = '3-persoons';
const QUAD = '4-persoons';

function run(pilgrims: PilgrimForAssignment[], rooms: RoomDefinition[]) {
  const allocation = allocate({ pilgrims, rooms, roomTypePlaces: LEGACY_ROOM_TYPE_PLACES });
  return { pilgrims, rooms, allocation };
}

function seat(room: RoomDefinition, occupant: PilgrimForAssignment): RoomDefinition {
  room.occupants.push(occupant);
  room.gender_type = occupant.gender === 'female' ? 'Female' : 'Male';
  return room;
}

function twoCouples(chooses: boolean): PilgrimForAssignment[] {
  const group = (name: string) => (chooses ? name : null);
  return makeBooking('B1', [
    { id: 'ahmed', last_name: 'El Amrani', gender: 'male', roommate_group: group('1') },
    { id: 'fatima', last_name: 'Tahiri', gender: 'female', roommate_group: group('1') },
    { id: 'youssef', last_name: 'Tahiri', gender: 'male', roommate_group: group('2') },
    { id: 'khadija', last_name: 'Bennani', gender: 'female', roommate_group: group('2') },
  ]);
}

beforeEach(resetCounters);

describe('roommates chosen by the customer', () => {
  it('[1] keeps both couples of one booking together', () => {
    const result = run(twoCouples(true), makeRooms([{ count: 2, capacity: 2 }]));

    expectPilgrimsInSameRoom(result, ['ahmed', 'fatima']);
    expectPilgrimsInSameRoom(result, ['youssef', 'khadija']);
    expectNoneUnassigned(result);
    expectAllInvariants(result);
  });

  it('[1] without choices still pairs on last name, as before', () => {
    const result = run(twoCouples(false), makeRooms([{ count: 2, capacity: 2 }]));

    expectPilgrimsInSameRoom(result, ['ahmed', 'khadija']);
    expectPilgrimsInSameRoom(result, ['youssef', 'fatima']);
  });

  it('[6] follows the choice over a 4-person and a 2-person room', () => {
    const four = makeBooking('B1', Array(4).fill({}), {
      room_type_booked: QUAD,
      roommate_group: 'quad',
    });
    const two = makeBooking('B1', [{ gender: 'male' }, { gender: 'female' }], {
      room_type_booked: DOUBLE,
      roommate_group: 'double',
    });
    const result = run(
      [...two, ...four],
      [makeRoom({ capacity: 2 }), makeRoom({ capacity: 4 }), makeRoom({ capacity: 4 })],
    );

    expectPilgrimsInSameRoom(
      result,
      four.map((pilgrim) => pilgrim.id),
    );
    expectPilgrimsInSameRoom(
      result,
      two.map((pilgrim) => pilgrim.id),
    );
    expectAllInvariants(result);
  });

  it('[14] keeps two bookings that each leave one bed free in their own rooms', () => {
    const first = makeBooking('B1', [{ roommate_group: 'B1-1' }]);
    const second = makeBooking('B2', [{ roommate_group: 'B2-1' }]);
    const result = run([...first, ...second], makeRooms([{ count: 2, capacity: 2 }]));

    expectNoneUnassigned(result);
    expect(pilgrimRoom(result, first[0].id)).not.toBe(pilgrimRoom(result, second[0].id));
  });

  it('places a couple together although the booking does not have to share rooms', () => {
    const couple = makeBooking('B1', [{ gender: 'male' }, { gender: 'female' }], {
      co_bookers_together: false,
      roommate_group: 'B1-1',
    });
    const result = run(couple, makeRooms([{ count: 2, capacity: 2 }]));

    expectPilgrimsInSameRoom(
      result,
      couple.map((pilgrim) => pilgrim.id),
    );
    expect(pilgrimRoom(result, couple[0].id)?.gender_type).toBe('Mixed');
  });

  it('places the groups before the pilgrims without a choice', () => {
    const group = makeBooking('B2', [{}, {}], { roommate_group: 'B2-1' });
    const others = makeBooking('B1', [{}, {}]);
    const result = run([...others, ...group], [makeRoom({ capacity: 2 })]);

    expectPilgrimsInSameRoom(
      result,
      group.map((pilgrim) => pilgrim.id),
    );
    expect(result.allocation.unassigned.map((reason) => reason.pilgrim_id).sort()).toEqual(
      others.map((pilgrim) => pilgrim.id).sort(),
    );
  });

  it('gives two rooms of one booking two hotel rooms, also when they would fit in one', () => {
    const rooms = makeRooms([{ count: 2, capacity: 3 }]);
    const booking = makeBooking(
      'B1',
      [{ roommate_group: '1' }, { roommate_group: '1' }, { roommate_group: '2' }],
      { room_type_booked: TRIPLE },
    );
    const result = run(booking, rooms);

    expect(rooms.map((room) => room.occupants.length)).toEqual([2, 1]);
    expectNoneUnassigned(result);
  });

  it('shares a room of the own booking when no other room is left', () => {
    const booking = makeBooking(
      'B1',
      [{ roommate_group: '1' }, { roommate_group: '1' }, { roommate_group: '2' }],
      { room_type_booked: TRIPLE },
    );
    const result = run(booking, [makeRoom({ capacity: 3 })]);

    expectNoneUnassigned(result);
  });
});

describe('a free place in a chosen room', () => {
  const chosen = (shared: Partial<PilgrimForAssignment> = {}) =>
    makeBooking('B1', [{ id: 'chooser' }], { roommate_group: '1', ...shared });

  it('may be filled by a person of the same booking without a choice', () => {
    const [other] = makeBooking('B1', [{}]);
    const result = run([...chosen(), other], [makeRoom({ capacity: 2 })]);

    expectPilgrimsInSameRoom(result, ['chooser', other.id]);
  });

  it('is not given to another booking when the booking shares no rooms', () => {
    const [stranger] = makeBooking('B2', [{ co_bookers_together: false }]);
    const result = run([...chosen(), stranger], [makeRoom({ capacity: 2 })]);

    expect(pilgrimRoom(result, stranger.id)).toBeUndefined();
    expect(pilgrimRoom(result, 'chooser')).toBeDefined();
  });

  it('may be given to another booking when both share rooms', () => {
    const [stranger] = makeBooking('B2', [{ co_bookers_together: false }]);
    const result = run(
      [...chosen({ co_bookers_together: false }), stranger],
      [makeRoom({ capacity: 2 })],
    );

    expectPilgrimsInSameRoom(result, ['chooser', stranger.id]);
  });
});

describe('a person without a choice in a booking that travels together', () => {
  const husband = (overrides: Partial<PilgrimForAssignment> = {}) =>
    makePilgrim({ id: 'husband', booking_number: 'B1', roommate_group: '1', ...overrides });
  const wife = (overrides: Partial<PilgrimForAssignment> = {}) =>
    makePilgrim({ id: 'wife', booking_number: 'B1', gender: 'female', ...overrides });

  it('shares the room that only the husband chose', () => {
    const result = run([wife(), husband()], makeRooms([{ count: 2, capacity: 2 }]));

    expectPilgrimsInSameRoom(result, ['husband', 'wife']);
    expectAllInvariants(result);
  });

  it('joins a family in the 4-person room it chose', () => {
    const family = makeBooking('B1', [{}, { gender: 'female' }, {}], {
      room_type_booked: QUAD,
      roommate_group: '1',
    });
    const child = wife({ id: 'child', room_type_booked: QUAD });
    const result = run([child, ...family], makeRooms([{ count: 2, capacity: 4 }]));

    expectPilgrimsInSameRoom(result, ['child', ...family.map((pilgrim) => pilgrim.id)]);
  });

  it('takes the chosen room with the fewest free places', () => {
    const three = makeBooking('B1', [{}, {}, {}], {
      room_type_booked: QUAD,
      roommate_group: '1',
    });
    const two = makeBooking('B1', [{}, {}], { room_type_booked: QUAD, roommate_group: '2' });
    const child = wife({ room_type_booked: QUAD });
    const result = run([child, ...two, ...three], makeRooms([{ count: 2, capacity: 4 }]));

    expectPilgrimsInSameRoom(result, ['wife', ...three.map((pilgrim) => pilgrim.id)]);
  });

  it('does not join the chosen room of another booking', () => {
    const stranger = wife({ booking_number: 'B2' });
    const result = run([husband(), stranger], makeRooms([{ count: 2, capacity: 2 }]));

    expectNoneUnassigned(result);
    expect(pilgrimRoom(result, 'wife')).not.toBe(pilgrimRoom(result, 'husband'));
  });

  it('does not join a chosen room of another type than booked', () => {
    const chosen = husband({ room_type_booked: TRIPLE });
    const result = run([chosen, wife()], [makeRoom({ capacity: 3 }), makeRoom({ capacity: 2 })]);

    expect(pilgrimRoom(result, 'wife')?.room_type).toBe(DOUBLE);
  });

  it('does not join a full chosen room', () => {
    const couple = [husband(), husband({ id: 'brother' })];
    const result = run([...couple, wife()], makeRooms([{ count: 2, capacity: 2 }]));

    expectPilgrimsInSameRoom(result, ['husband', 'brother']);
    expect(pilgrimRoom(result, 'wife')).not.toBe(pilgrimRoom(result, 'husband'));
  });

  it('is not attracted by a seated person of the booking without a choice', () => {
    const room = seat(makeRoom({ capacity: 2 }), husband({ roommate_group: null }));
    const free = makeRoom({ capacity: 2 });
    const result = run([wife()], [room, free]);

    expect(pilgrimRoom(result, 'wife')).toBe(free);
  });

  it('is attracted by a seated person who chose the room', () => {
    const room = seat(makeRoom({ capacity: 2 }), husband());
    const result = run([wife()], [makeRoom({ capacity: 2 }), room]);

    expect(pilgrimRoom(result, 'wife')).toBe(room);
  });

  it.each([
    ['both', false, false],
    ['the newcomer', true, false],
    ['the chooser', false, true],
  ])('keeps men and women apart when %s does not travel together', (_who, chooser, newcomer) => {
    const result = run(
      [husband({ co_bookers_together: chooser }), wife({ co_bookers_together: newcomer })],
      makeRooms([{ count: 2, capacity: 2 }]),
    );

    expectNoneUnassigned(result);
    expect(pilgrimRoom(result, 'wife')).not.toBe(pilgrimRoom(result, 'husband'));
  });
});

describe('a group that does not fit', () => {
  it('is not split to fill another room', () => {
    const rooms = [
      seat(makeRoom({ capacity: 2 }), makePilgrim({ booking_number: 'B1' })),
      seat(makeRoom({ capacity: 2 }), makePilgrim({ booking_number: 'B1' })),
    ];
    const group = makeBooking('B1', [{}, {}], { roommate_group: '1' });
    const result = run(group, rooms);

    expect(result.allocation.assignments).toEqual([]);
    expect(result.allocation.unassigned.map((reason) => reason.reason_code)).toEqual([
      'BOOKING_EXCLUSIVITY_CONFLICT',
      'BOOKING_EXCLUSIVITY_CONFLICT',
    ]);
  });

  it('says that they do not fit together when every room has one place left', () => {
    const apart = { co_bookers_together: false };
    const rooms = [1, 2].map(() => seat(makeRoom({ capacity: 2 }), makePilgrim(apart)));
    const group = makeBooking('B1', [{}, {}], { ...apart, roommate_group: '1' });
    const result = run(group, rooms);

    expect(result.allocation.assignments).toEqual([]);
    expect(result.allocation.unassigned[0].reason_code).toBe('BOOKING_EXCLUSIVITY_CONFLICT');
  });

  it('says that the rooms are full when they are', () => {
    const group = makeBooking('B1', [{}, {}], { roommate_group: '1' });
    const room = makeRoom({ capacity: 1, room_type: DOUBLE, occupants: [makePilgrim()] });
    const wide = makeRoom({
      capacity: 2,
      occupants: [makePilgrim(), makePilgrim()],
    });
    const result = run(group, [room, wide]);

    expect(result.allocation.unassigned.map((reason) => reason.reason_code)).toEqual([
      'CAPACITY_EXHAUSTED',
      'CAPACITY_EXHAUSTED',
    ]);
  });

  it('keeps the usual reason when a room has the places but not for this gender', () => {
    const occupant = makePilgrim({ gender: 'male', co_bookers_together: false });
    const room = seat(makeRoom({ capacity: 3 }), occupant);
    const women = makeBooking('B1', [{}, {}], {
      gender: 'female',
      co_bookers_together: false,
      room_type_booked: TRIPLE,
      roommate_group: '1',
    });
    const result = run(women, [room]);

    expect(result.allocation.unassigned[0].reason_code).toBe('NO_ROOM_FOR_GENDER');
  });

  it('reports a room type that the hotel does not have', () => {
    const group = makeBooking('B1', [{}, {}], { roommate_group: '1', room_type_booked: QUAD });
    const result = run(group, [makeRoom({ capacity: 2 })]);

    expect(result.allocation.unassigned.map((reason) => reason.reason_code)).toEqual([
      'NO_ROOM_OF_TYPE',
      'NO_ROOM_OF_TYPE',
    ]);
  });

  it('is divided as before when it is larger than every room', () => {
    const group = makeBooking('B1', [{}, {}, {}], { roommate_group: '1' });
    const result = run(group, makeRooms([{ count: 2, capacity: 2 }]));

    expectNoneUnassigned(result);
    expect(result.rooms.map((room) => room.occupants.length)).toEqual([2, 1]);
    expectAllInvariants(result);
  });
});

describe('a roommate who already has a room', () => {
  const seated = (overrides: Partial<PilgrimForAssignment> = {}) =>
    makePilgrim({ id: 'seated', booking_number: 'B1', roommate_group: '1', ...overrides });

  it('is joined, also by a partner of the other gender', () => {
    const rooms = [makeRoom({ capacity: 2 }), seat(makeRoom({ capacity: 2 }), seated())];
    const added = makePilgrim({ booking_number: 'B1', roommate_group: '1', gender: 'female' });
    const result = run([added], rooms);

    expect(pilgrimRoom(result, added.id)).toBe(rooms[1]);
    expect(rooms[1].gender_type).toBe('Mixed');
  });

  it('is joined although somebody of the same booking shares the room', () => {
    const room = seat(
      seat(makeRoom({ capacity: 3 }), makePilgrim({ booking_number: 'B1' })),
      seated(),
    );
    const added = makePilgrim({
      booking_number: 'B1',
      roommate_group: '1',
      gender: 'female',
      room_type_booked: TRIPLE,
    });
    const result = run([added], [makeRoom({ capacity: 3 }), room]);

    expect(pilgrimRoom(result, added.id)).toBe(room);
  });

  it('is not joined by another gender when a stranger shares the room', () => {
    const apart = { co_bookers_together: false };
    const room = seat(seat(makeRoom({ capacity: 3 }), makePilgrim(apart)), seated(apart));
    const added = makePilgrim({
      ...apart,
      booking_number: 'B1',
      roommate_group: '1',
      gender: 'female',
      room_type_booked: TRIPLE,
    });
    const free = makeRoom({ capacity: 3 });
    const result = run([added], [free, room]);

    expect(pilgrimRoom(result, added.id)).toBe(free);
  });

  it('is not joined by another gender when a non-sharing person joins a sharing room', () => {
    const room = seat(
      seat(makeRoom({ capacity: 3 }), makePilgrim({ booking_number: 'B1' })),
      seated(),
    );
    const added = makePilgrim({
      booking_number: 'B1',
      roommate_group: '1',
      gender: 'female',
      room_type_booked: TRIPLE,
      co_bookers_together: false,
    });
    const free = makeRoom({ capacity: 3 });
    const result = run([added], [free, room]);

    expect(pilgrimRoom(result, added.id)).toBe(free);
  });

  it('with a full room: the newcomer gets a free room of the booked type', () => {
    const full = seat(
      seat(makeRoom({ capacity: 2 }), seated()),
      makePilgrim({ booking_number: 'B1' }),
    );
    const added = makePilgrim({ booking_number: 'B1', roommate_group: '1' });
    const free = makeRoom({ capacity: 2 });
    const result = run([added], [full, makeRoom({ capacity: 4 }), free]);

    expect(pilgrimRoom(result, added.id)).toBe(free);
  });
});

describe('a person without a bed', () => {
  function family(mainBookerId: string) {
    const adults = makeBooking('B1', [
      { id: 'first', roommate_group: '1' },
      { id: 'second', roommate_group: '2' },
    ]).map((pilgrim) => ({ ...pilgrim, is_main_booker: pilgrim.id === mainBookerId }));
    return { adults, baby: makePilgrim({ booking_number: 'B1', room_type_booked: '' }) };
  }

  it.each(['first', 'second'])('[7] follows the main booker (%s)', (mainBookerId) => {
    const { adults, baby } = family(mainBookerId);
    const result = run(adults, makeRooms([{ count: 2, capacity: 2 }]));

    attachBabiesToBookingRooms([baby], result.allocation, [...adults, baby]);

    expectPilgrimsInSameRoom(result, [mainBookerId, baby.id]);
  });

  it('follows the first room of the booking when the main booker has no room here', () => {
    const { adults, baby } = family('elsewhere');
    const result = run(adults, makeRooms([{ count: 2, capacity: 2 }]));

    attachBabiesToBookingRooms([baby], result.allocation, [...adults, baby]);

    expectPilgrimsInSameRoom(result, ['first', baby.id]);
  });
});

describe('[8] nobody chose a room', () => {
  /** The result of the matcher before card #865. */
  const ROOMS_BEFORE: Record<string, Array<keyof typeof PILGRIM_IDS>> = {
    '001': ['Mohammed'],
    '002': ['Fatima'],
    '003': ['Othman', 'Khalid'],
    '004': ['Latifa', 'Youssra'],
    '005': ['Badr', 'Warda'],
    '006': ['Hayat', 'Hajar'],
    '007': ['Samet', 'Merve', 'Burak'],
    '008': ['Hamid', 'Harun'],
    '009': ['Ghandi', 'Ayesha', 'Ishaan', 'Noor'],
    '010': ['Yassir', 'Yaacoub'],
    '011': ['Yara', 'Yamini'],
    '012': ['Zaid', 'Issam'],
    '013': ['Zayneb', 'Lotte'],
    '014': ['Thijs'],
    '015': [],
  };

  it('fills an empty hotel exactly as before', () => {
    const { rooms, allocation } = run(SCENARIO_PILGRIMS, buildScenarioRooms());

    const occupantIds = Object.fromEntries(
      rooms.map((room) => [room.room_number, room.occupants.map((occupant) => occupant.id)]),
    );
    const expected = Object.fromEntries(
      Object.entries(ROOMS_BEFORE).map(([number, names]) => [
        number,
        names.map((name) => PILGRIM_IDS[name]),
      ]),
    );
    expect(occupantIds).toEqual(expected);
    expect(allocation.unassigned).toEqual([]);
  });
});
