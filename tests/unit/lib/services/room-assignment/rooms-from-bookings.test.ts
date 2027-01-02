/* eslint-disable no-magic-numbers */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  countOf,
  DOUBLE,
  hotelOf,
  leaveHotel,
  MAKKAH,
  MEDINA,
  moveByHand,
  type PilgrimFixture,
  resetWorld,
  roommatesIn,
  roomsIn,
  TRIP_ID,
  world,
} from './trip-run-world';

import type { RoomAssignmentRunMode } from '@/lib/services/room-assignment/types';

/** Card #853: with `from_bookings` an automatic run first adds the rooms the bookings need. */

vi.mock('@/lib/supabase/admin', async () => {
  const { supabaseFake } = await import('./trip-run-world');
  return { getSupabaseAdmin: () => supabaseFake };
});
vi.mock('@/lib/monitoring/alert', async () => ({
  sendAlert: (await import('./trip-run-world')).sendAlert,
}));

const { performTripRoomAssignment } =
  await import('@/lib/services/room-assignment/trip-run-service');
const { performAutomaticRoomAssignment } =
  await import('@/lib/services/room-assignment/room-assignment-service');

const SINGLE = '1-persoons';
const TRIPLE = '3-persoons';
const QUAD = '4-persoons';
const PLACES = { [SINGLE]: 1, [DOUBLE]: 2, [TRIPLE]: 3, [QUAD]: 4 };
const PRICE = 1250;
const NO_ROOMS = { medina: 0, mekka: 0 };
const UPGRADE = 'address';

const run = (mode: RoomAssignmentRunMode = 'rebuild') =>
  performTripRoomAssignment({ tripId: TRIP_ID, assignedBy: 'user-1', mode });

const runHotel = (accommodationId: string, mode: RoomAssignmentRunMode = 'rebuild') =>
  performAutomaticRoomAssignment({
    accommodationId,
    tripId: TRIP_ID,
    assignedBy: 'user-1',
    mode,
  });

/** Every hotel offers every room type with a price, and has no rooms yet. */
function storeRoomTypes(): void {
  world.counts = world.hotels.flatMap((hotel) =>
    (hotel.types ?? Object.keys(world.places)).map((room_type) => ({
      accommodation_id: hotel.id,
      room_type,
      count: world.rooms.filter(
        (room) => room.hotel === hotel.id && (room.type ?? DOUBLE) === room_type,
      ).length,
      price_per_person: PRICE,
      is_bookable: true,
    })),
  );
}

function startFromBookings(pilgrims: PilgrimFixture[], rooms = NO_ROOMS): void {
  resetWorld(pilgrims, rooms);
  world.places = PLACES;
  world.roomCountMode = 'from_bookings';
  storeRoomTypes();
}

const booking = (
  number: string,
  ids: string[],
  rest: Partial<PilgrimFixture> = {},
): PilgrimFixture[] => ids.map((id) => ({ id, booking: number, ...rest }));

/** Room type -> number of rooms of this hotel. */
function roomTypesIn(hotelId: string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const room of world.rooms.filter(({ hotel }) => hotel === hotelId)) {
    const type = room.type ?? DOUBLE;
    counts[type] = (counts[type] ?? 0) + 1;
  }
  return counts;
}

const numbersIn = (hotelId: string) =>
  world.rooms.filter(({ hotel }) => hotel === hotelId).map((room) => room.number ?? room.id);

/** The stored count of every room type is the number of rooms; the price is never touched. */
function expectCountsToMatch(): void {
  for (const row of world.counts) {
    expect(row).toMatchObject({
      count: roomTypesIn(row.accommodation_id)[row.room_type] ?? 0,
      price_per_person: PRICE,
      is_bookable: true,
    });
  }
}

const snapshot = () =>
  structuredClone({ rooms: world.rooms, assignments: world.assignments, counts: world.counts });

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('the rooms the bookings need', () => {
  it('creates them in every hotel and places everybody', async () => {
    startFromBookings([
      ...booking('B1', ['ahmed', 'bilal', 'chafik', 'driss'], { roomType: QUAD }),
      ...booking('B2', ['emir', 'farah'], { roomType: DOUBLE }),
      ...booking('B3', ['ghali'], { roomType: SINGLE }),
    ]);

    const outcome = await run();

    expect(roomTypesIn(MEDINA)).toEqual({ [SINGLE]: 1, [DOUBLE]: 1, [QUAD]: 1 });
    expect(roomTypesIn(MAKKAH)).toEqual(roomTypesIn(MEDINA));
    expect(numbersIn(MEDINA)).toEqual(['001', '002', '003']);
    expect(outcome.hotels.map(({ assigned, unplaced }) => ({ assigned, unplaced }))).toEqual([
      { assigned: 7, unplaced: [] },
      { assigned: 7, unplaced: [] },
    ]);
    expectCountsToMatch();
  });

  it('does the same in a run of one hotel, and leaves the other hotel alone', async () => {
    startFromBookings(booking('B1', ['ahmed', 'bilal']));

    await runHotel(MAKKAH);

    expect(roommatesIn(MAKKAH)).toEqual([['ahmed', 'bilal']]);
    expect(roomTypesIn(MEDINA)).toEqual({});
    expectCountsToMatch();
  });

  it('gives a family one mixed room, with the baby and without an extra bed for it', async () => {
    startFromBookings([
      { id: 'vader', booking: 'B1', roomType: TRIPLE, isMainBooker: true },
      { id: 'moeder', booking: 'B1', roomType: TRIPLE, gender: 'female' },
      { id: 'zoon', booking: 'B1', roomType: TRIPLE },
      { id: 'baby', booking: 'B1', roomType: null },
    ]);

    await run();

    expect(roomTypesIn(MEDINA)).toEqual({ [TRIPLE]: 1 });
    expect(roommatesIn(MEDINA)).toEqual([['baby', 'moeder', 'vader', 'zoon']]);
  });

  it('follows the rooms a booking chose, also when one room would hold everybody', async () => {
    startFromBookings([
      { id: 'ahmed', booking: 'B1', chosenRoom: 1 },
      { id: 'bilal', booking: 'B1', chosenRoom: 2 },
    ]);

    await run();

    expect(roommatesIn(MEDINA)).toEqual([['ahmed'], ['bilal']]);
  });

  it('shares rooms between single men and between single women, never between both', async () => {
    const alone = { together: false, roomType: TRIPLE };
    startFromBookings([
      ...['m1', 'm2', 'm3', 'm4'].flatMap((id) => booking(`B-${id}`, [id], alone)),
      ...['v1', 'v2'].flatMap((id) => booking(`B-${id}`, [id], { ...alone, gender: 'female' })),
    ]);

    await run();

    expect(roommatesIn(MEDINA)).toEqual([['m1', 'm2', 'm3'], ['m4'], ['v1', 'v2']]);
    expect(roommatesIn(MAKKAH)).toEqual(roommatesIn(MEDINA));
  });

  it('gives a room type the hotel does not offer no room and says who is left', async () => {
    startFromBookings([
      ...booking('B1', ['ahmed'], { roomType: SINGLE }),
      ...booking('B2', ['bilal', 'chafik']),
    ]);
    world.hotels = world.hotels.map((hotel) => ({ ...hotel, types: [DOUBLE] }));
    storeRoomTypes();

    const outcome = await run();

    expect(roomTypesIn(MEDINA)).toEqual({ [DOUBLE]: 1 });
    expect(outcome.hotels[0].unplaced).toMatchObject([
      { pilgrim_id: 'ahmed', reason_code: 'NO_ROOM_OF_TYPE' },
    ]);
  });
});

describe('a stay with an upgrade hotel', () => {
  it('creates rooms only in the hotel that was booked', async () => {
    startFromBookings([
      ...booking('B1', ['ahmed', 'bilal']),
      ...booking('B2', ['chafik', 'driss'], { upgrade: UPGRADE }),
    ]);
    world.hotels.push({
      id: UPGRADE,
      name: 'The Address',
      checkIn: '2027-05-05',
      upgradeOf: MAKKAH,
    });
    storeRoomTypes();

    await run();

    expect(roommatesIn(MAKKAH)).toEqual([['ahmed', 'bilal']]);
    expect(roommatesIn(UPGRADE)).toEqual([['chafik', 'driss']]);
    expect(roomTypesIn(MEDINA)).toEqual({ [DOUBLE]: 2 });
    expect(roomTypesIn(MAKKAH)).toEqual({ [DOUBLE]: 1 });
    expect(roomTypesIn(UPGRADE)).toEqual({ [DOUBLE]: 1 });
    expectCountsToMatch();
  });
});

describe('rooms that are there already', () => {
  it('leaves the room of a guide alone and adds a room beside it', async () => {
    startFromBookings(booking('B1', ['ahmed', 'bilal']), { medina: 1, mekka: 0 });
    world.guideRooms = ['medina-1'];

    await run();

    expect(Object.values(roomsIn(MEDINA))).not.toContain('medina-1');
    expect(roomTypesIn(MEDINA)).toEqual({ [DOUBLE]: 2 });
    expect(roomTypesIn(MAKKAH)).toEqual({ [DOUBLE]: 1 });
    expectCountsToMatch();
  });

  it('needs no room for a pilgrim who sleeps in the room of a guide', async () => {
    startFromBookings(booking('B1', ['ahmed']), { medina: 1, mekka: 1 });
    world.guideRooms = ['medina-1'];
    moveByHand('ahmed', 'medina-1');

    await run();

    expect(roomsIn(MEDINA)).toEqual({ ahmed: 'medina-1' });
    expect(roomTypesIn(MEDINA)).toEqual({ [DOUBLE]: 1 });
  });

  it('fills the empty rooms first and only numbers what is missing', async () => {
    startFromBookings([...booking('B1', ['ahmed', 'bilal']), ...booking('B2', ['chafik'])]);
    world.rooms = [{ id: 'own', hotel: MEDINA, number: '002' }];
    storeRoomTypes();

    await runHotel(MEDINA);

    expect(numbersIn(MEDINA)).toEqual(['002', '001']);
    expect(Object.values(roomsIn(MEDINA))).toContain('own');
    expectCountsToMatch();
  });

  it('keeps rooms nobody needs', async () => {
    startFromBookings(booking('B1', ['ahmed', 'bilal']), { medina: 3, mekka: 3 });

    await run();

    expect(roomTypesIn(MEDINA)).toEqual({ [DOUBLE]: 3 });
    expect(world.log).not.toContain('insert:room_availability');
  });
});

describe('a run after the first one', () => {
  const FAMILY = booking('B1', ['ahmed', 'bilal', 'chafik'], { roomType: TRIPLE });

  it.each(['rebuild', 'unplaced_only'] as const)('adds nothing (%s)', async (mode) => {
    startFromBookings([...FAMILY, ...booking('B2', ['driss'], { together: false })]);
    await run();
    const { rooms, counts } = snapshot();

    await run(mode);

    expect(world.rooms).toEqual(rooms);
    expect(world.counts.map(({ count }) => count)).toEqual(counts.map(({ count }) => count));
  });

  it('adds one room for an extra booking and leaves moves by hand alone', async () => {
    startFromBookings([...FAMILY, ...booking('B2', ['driss', 'emir'])]);
    await run();
    const before = snapshot();
    world.pilgrims.push(...booking('B3', ['farid', 'ghali']));

    await run('unplaced_only');

    expect(world.rooms.slice(0, before.rooms.length)).toEqual(before.rooms);
    expect(world.rooms).toHaveLength(before.rooms.length + world.hotels.length);
    expect(world.assignments).toEqual(expect.arrayContaining(before.assignments));
    expect(roommatesIn(MAKKAH)).toContainEqual(['farid', 'ghali']);
    expectCountsToMatch();
  });

  it('adds no room for somebody who fits in a shared room', async () => {
    const alone = { together: false };
    startFromBookings(booking('B1', ['ahmed'], alone));
    await run();
    world.pilgrims.push(...booking('B2', ['bilal'], alone));

    await run('unplaced_only');

    expect(roommatesIn(MEDINA)).toEqual([['ahmed', 'bilal']]);
    expect(roomTypesIn(MEDINA)).toEqual({ [DOUBLE]: 1 });
  });
});

describe('a trip with fixed numbers', () => {
  it.each(['fixed', null, undefined, 'something else'])('adds no room (%s)', async (mode) => {
    startFromBookings([...booking('B1', ['ahmed', 'bilal']), ...booking('B2', ['chafik'])], {
      medina: 1,
      mekka: 1,
    });
    world.roomCountMode = mode;

    const outcome = await run();

    expect(roomTypesIn(MEDINA)).toEqual({ [DOUBLE]: 1 });
    expect(outcome.hotels[0].unplaced).toMatchObject([{ pilgrim_id: 'chafik' }]);
    expect(world.log).not.toContain('insert:room_availability');
  });
});

describe('a run that fails half way', () => {
  const COUPLES = [...booking('B1', ['ahmed', 'bilal']), ...booking('B2', ['chafik', 'driss'])];

  function startWithOneRoom(): ReturnType<typeof snapshot> {
    startFromBookings(COUPLES, { medina: 1, mekka: 1 });
    moveByHand('ahmed', 'medina-1');
    return snapshot();
  }

  const withoutTimes = ({ rooms, assignments, counts }: ReturnType<typeof snapshot>) => ({
    rooms: rooms.filter((room) => room.hotel === MEDINA),
    assignments: assignments.filter((row) => hotelOf(row.room_availability_id) === MEDINA),
    counts: counts
      .filter((row) => row.accommodation_id === MEDINA)
      .map(({ room_type, count }) => ({ room_type, count })),
  });

  it('leaves the hotel as it was when the pilgrims cannot be placed', async () => {
    const before = startWithOneRoom();
    world.refusedHotels = [MEDINA];

    const outcome = await run();

    expect(outcome.hotels.map(({ status }) => status)).toEqual(['failed', 'assigned']);
    expect(outcome.hotels[0]).not.toHaveProperty('restoreFailed');
    expect(withoutTimes(snapshot())).toEqual(withoutTimes(before));
    expect(roomTypesIn(MAKKAH)).toEqual({ [DOUBLE]: 2 });
  });

  it('removes every added room of a large trip', async () => {
    const everybody = Array.from({ length: 230 }, (_, i) => booking(`B${i}`, [`p${i}`])).flat();
    startFromBookings(everybody);
    world.refusedHotels = [MEDINA];

    const outcome = await run();

    expect(outcome.hotels[0]).toMatchObject({ status: 'failed' });
    expect(roomTypesIn(MEDINA)).toEqual({});
    expect(roomTypesIn(MAKKAH)).toEqual({ [DOUBLE]: 230 });
    expect(world.log.filter((entry) => entry === 'delete:room_availability')).toHaveLength(3);
    expectCountsToMatch();
  });

  it('leaves the hotel as it was when the rooms cannot be created', async () => {
    const before = startWithOneRoom();
    world.refusedWrites = ['insert:room_availability'];

    const outcome = await run();

    expect(outcome.hotels[0]).toMatchObject({ status: 'failed' });
    expect(withoutTimes(snapshot())).toEqual(withoutTimes(before));
  });

  it('says so when the number of rooms cannot be put back, and removes the rooms', async () => {
    const before = startWithOneRoom();
    world.refusedWrites = ['update:room_type_counts'];

    const outcome = await run();

    expect(outcome.hotels[0]).toMatchObject({ status: 'failed', restoreFailed: true });
    expect(withoutTimes(snapshot())).toEqual(withoutTimes(before));
  });

  it('keeps an added room that somebody was placed in by hand meanwhile', async () => {
    startWithOneRoom();
    world.refusedHotels = [MEDINA];
    const placedByHand = vi.fn();
    world.beforeReadOccupied = () => {
      const added = world.rooms.find((room) => room.hotel === MEDINA && room.id !== 'medina-1');
      if (added) {
        leaveHotel('driss', MEDINA);
        moveByHand('driss', added.id);
        placedByHand(added.id);
      }
      world.beforeReadOccupied = null;
    };

    await run();

    expect(placedByHand).toHaveBeenCalledOnce();
    expect(roomsIn(MEDINA)).toEqual({
      ahmed: 'medina-1',
      driss: placedByHand.mock.calls[0][0],
    });
    expect(countOf(MEDINA)).toBe(2);
  });
});

/** A small repeatable generator: the same trips in every test run. */
function randomNumbers(seed: number): (below: number) => number {
  let state = seed;
  return (below) => {
    state = (state * 48271) % 2147483647;
    return state % below;
  };
}

function randomBooking(number: string, random: (below: number) => number): PilgrimFixture[] {
  const types = Object.keys(PLACES);
  const together = random(3) > 0;
  const chooses = random(2) === 0;
  return Array.from({ length: 1 + random(6) }, (_, index) => ({
    id: `${number}-${index}`,
    booking: number,
    gender: random(2) === 0 ? 'male' : 'female',
    roomType: random(9) === 0 ? null : types[random(types.length)],
    together: random(8) === 0 ? !together : together,
    isMainBooker: index === 0,
    ...(chooses ? { chosenRoom: 1 + random(3) } : {}),
  }));
}

describe('any trip', () => {
  const SEEDS = Array.from({ length: 60 }, (_, index) => index + 1);
  const bedTakers = () => world.pilgrims.filter((pilgrim) => pilgrim.roomType !== null);

  const expectEverybodyPlaced = () => {
    for (const hotel of [MEDINA, MAKKAH]) {
      const placed = roomsIn(hotel);
      expect(bedTakers().filter((pilgrim) => !placed[pilgrim.id])).toEqual([]);
    }
  };

  it.each(SEEDS)('places everybody, and a second run adds nothing (trip %i)', async (seed) => {
    const random = randomNumbers(seed);
    const bookings = Array.from({ length: 12 }, (_, i) => randomBooking(`B${i}`, random));
    startFromBookings(bookings.slice(0, 10).flat());

    await run();
    expectEverybodyPlaced();
    expectCountsToMatch();
    expect(new Set(world.assignments.map((row) => row.room_availability_id)).size).toBe(
      world.rooms.length,
    );
    const first = snapshot();

    world.pilgrims.reverse();
    await run('rebuild');
    expect(world.rooms).toEqual(first.rooms);
    await run('unplaced_only');
    expect(world.rooms).toEqual(first.rooms);

    world.pilgrims.push(...bookings.slice(10).flat());
    await run('unplaced_only');
    expectEverybodyPlaced();
    expectCountsToMatch();
    expect(world.rooms.slice(0, first.rooms.length)).toEqual(first.rooms);
    expect(world.assignments.length).toBeGreaterThanOrEqual(first.assignments.length);
  });
});
