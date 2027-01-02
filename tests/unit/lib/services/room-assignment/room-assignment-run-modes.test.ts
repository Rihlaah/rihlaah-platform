import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fixedRoomsTrips } from './trips-table';

import type { RoomAssignmentRunMode } from '@/lib/services/room-assignment/types';

/**
 * Card #865: "Alles opnieuw" (`rebuild`) and "Alleen pelgrims zonder kamer" (`unplaced_only`) with
 * chosen rooms. The fake database keeps the assignments between runs, so moves by hand and
 * repeated runs behave as they would against the real tables.
 */

const TRIP_ID = 'trip-1';
const HOTEL = 'hotel';
const UPGRADE = 'upgrade';
const DOUBLE = '2-persoons';

interface PilgrimFixture {
  id: string;
  booking: string;
  lastName?: string | null;
  gender?: 'male' | 'female';
  /** null = no bed (baby). */
  roomType?: string | null;
  /** The number of the booked room this person chose. */
  chosenRoom?: number;
  isMainBooker?: boolean;
  /** Booked hotel; HOTEL when the pilgrim has no upgrade. */
  hotel?: string;
}

interface World {
  hotels: Array<{ id: string; upgrade_of_id: string | null }>;
  rooms: Array<{ id: string; hotel: string }>;
  pilgrims: PilgrimFixture[];
  guideRooms: string[];
  /** pilgrim id -> room id */
  placed: Record<string, string>;
  /** Pilgrims placed on purpose in another hotel than booked. */
  confirmed: string[];
}

const world = {} as World;
const writes: string[] = [];
const insertMock = vi.fn();
const reasonsMock = vi.fn();
const genderMock = vi.fn();

const ok = (data: unknown) => Promise.resolve({ data, error: null });
const hotelOf = (roomId: string) => world.rooms.find((room) => room.id === roomId)?.hotel ?? '';

function deletePlaced(roomIds: string[], keep: string[]): void {
  writes.push('delete');
  world.placed = Object.fromEntries(
    Object.entries(world.placed).filter(
      ([pilgrimId, roomId]) => !roomIds.includes(roomId) || keep.includes(pilgrimId),
    ),
  );
}

const roomAssignments = {
  select: () => ({
    eq: (_column: string, hotel: string) =>
      ok(
        Object.entries(world.placed)
          .filter(([, roomId]) => hotelOf(roomId) === hotel)
          .map(([pilgrim_id, room_availability_id]) => ({ pilgrim_id, room_availability_id })),
      ),
    in: (_column: string, roomIds: string[]) =>
      ok(
        Object.entries(world.placed)
          .filter(([, roomId]) => roomIds.includes(roomId))
          .map(([pilgrim_id, room_availability_id]) => ({ pilgrim_id, room_availability_id })),
      ),
  }),
  delete: () => ({
    in: (_column: string, roomIds: string[]) => ({
      not: (_pilgrim: string, _operator: string, list: string) => {
        deletePlaced(roomIds, list.slice(1, -1).split(','));
        return ok(null);
      },
      then: (resolve: (value: unknown) => unknown) => {
        deletePlaced(roomIds, []);
        return ok(null).then(resolve);
      },
    }),
  }),
  insert: (rows: Array<{ pilgrim_id: string; room_availability_id: string }>) => {
    writes.push('insert');
    insertMock(rows.map((row) => row.pilgrim_id).sort());
    rows.forEach((row) => (world.placed[row.pilgrim_id] = row.room_availability_id));
    return ok(null);
  },
};

const roomAvailability = {
  select: () => ({
    eq: (_column: string, hotel: string) =>
      ok(
        world.rooms
          .filter((room) => room.hotel === hotel)
          .map((room) => ({ ...room, room_number: room.id, room_type: DOUBLE })),
      ),
  }),
  update: (patch: { gender_type: unknown }) => ({
    eq: (_column: string, roomId: string) => {
      genderMock(roomId, patch.gender_type);
      return ok(null);
    },
  }),
};

function tripPilgrimRow(pilgrim: PilgrimFixture) {
  const { id, booking, gender = 'male', roomType = DOUBLE, lastName = id } = pilgrim;
  return {
    pilgrim_id: id,
    booking_number: booking,
    room_type_booked: roomType,
    co_bookers_together: true,
    pilgrims: { id, first_name: id, last_name: lastName, gender },
  };
}

function bookingPilgrimRow(pilgrim: PilgrimFixture) {
  return {
    pilgrim_id: pilgrim.id,
    preferred_roomtype: pilgrim.roomType === undefined ? DOUBLE : pilgrim.roomType,
    preferred_room_number: pilgrim.chosenRoom ?? null,
    type: pilgrim.isMainBooker ? 'main' : 'additional',
    bookings: { trip_id: TRIP_ID, booking_number: pilgrim.booking },
  };
}

const rowsByColumn = (rows: () => unknown) => ({ select: () => ({ eq: () => ok(rows()) }) });

const TABLES: Record<string, unknown> = {
  trips: fixedRoomsTrips,
  room_assignments: roomAssignments,
  room_availability: roomAvailability,
  trip_pilgrims: rowsByColumn(() => world.pilgrims.map(tripPilgrimRow)),
  booking_pilgrims: rowsByColumn(() => world.pilgrims.map(bookingPilgrimRow)),
  trip_accommodations: rowsByColumn(() => world.hotels),
  room_type_counts: rowsByColumn(() => [{ room_type: DOUBLE, places: 2 }]),
  room_organizer_assignments: rowsByColumn(() => []),
  room_guide_assignments: rowsByColumn(() =>
    world.guideRooms.map((room) => ({ room_availability_id: room, guide: { gender: 'male' } })),
  ),
};

function stayRow(pilgrim: PilgrimFixture) {
  const booked = pilgrim.hotel ?? HOTEL;
  const room = world.placed[pilgrim.id];
  return {
    pilgrim_id: pilgrim.id,
    stay_accommodation_id: HOTEL,
    booked_accommodation_id: booked,
    actual_accommodation_id: room ? hotelOf(room) : booked,
    has_bed: pilgrim.roomType !== null,
    other_hotel_confirmed: world.confirmed.includes(pilgrim.id),
  };
}

function rpc(name: string, args: { p_reasons: Array<{ pilgrim_id: string }> }) {
  if (name === 'trip_pilgrim_stays') {
    return { eq: () => ok(world.pilgrims.map(stayRow)) };
  }
  reasonsMock(args.p_reasons.map((reason) => reason.pilgrim_id));
  return ok(null);
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: (table: string) => TABLES[table], rpc }),
}));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: vi.fn() }));

const { performAutomaticRoomAssignment } =
  await import('@/lib/services/room-assignment/room-assignment-service');

const run = (mode?: RoomAssignmentRunMode, hotel = HOTEL) =>
  performAutomaticRoomAssignment({
    accommodationId: hotel,
    tripId: TRIP_ID,
    assignedBy: 'user-1',
    mode,
  });

const AHMED: PilgrimFixture = { id: 'ahmed', booking: 'B1', chosenRoom: 1, isMainBooker: true };
const FATIMA: PilgrimFixture = { id: 'fatima', booking: 'B1', chosenRoom: 1, gender: 'female' };
const YOUSSEF: PilgrimFixture = { id: 'youssef', booking: 'B1', chosenRoom: 2 };
const KHADIJA: PilgrimFixture = { id: 'khadija', booking: 'B1', chosenRoom: 2, gender: 'female' };
const FAMILY = [AHMED, FATIMA, YOUSSEF, KHADIJA];

function roommates(): string[][] {
  const byRoom = new Map<string, string[]>();
  for (const [pilgrimId, roomId] of Object.entries(world.placed)) {
    byRoom.set(roomId, [...(byRoom.get(roomId) ?? []), pilgrimId].sort());
  }
  return [...byRoom.values()].sort((left, right) => left[0].localeCompare(right[0]));
}

const COUPLES = [
  ['ahmed', 'fatima'],
  ['khadija', 'youssef'],
];

beforeEach(() => {
  Object.assign(world, {
    hotels: [{ id: HOTEL, upgrade_of_id: null }],
    rooms: ['r1', 'r2', 'r3', 'r4'].map((id) => ({ id, hotel: HOTEL })),
    pilgrims: [...FAMILY],
    guideRooms: [],
    placed: {},
    confirmed: [],
  });
  writes.length = 0;
  [insertMock, reasonsMock, genderMock].forEach((mock) => mock.mockClear());
});

describe('"Alles opnieuw"', () => {
  it('[2] gives everybody the same roommates every time', async () => {
    await run('rebuild');
    expect(roommates()).toEqual(COUPLES);

    await run('rebuild');

    expect(roommates()).toEqual(COUPLES);
  });

  it('[12] undoes a move by hand: everybody is back with the chosen roommate', async () => {
    await run('rebuild');
    world.placed.fatima = 'r4';

    await run('rebuild');

    expect(roommates()).toEqual(COUPLES);
  });

  it('is what a run without a mode does', async () => {
    world.placed.fatima = 'r4';

    await run();

    expect(writes).toEqual(['delete', 'insert']);
    expect(roommates()).toEqual(COUPLES);
  });

  it('writes the gender of every room it offers', async () => {
    await run('rebuild');

    expect(genderMock.mock.calls.map(([roomId]) => roomId)).toEqual(['r1', 'r2', 'r3', 'r4']);
  });

  it('clears nothing when the plan fails', async () => {
    world.placed = { ahmed: 'r1' };
    // Sorting on a missing last name throws inside the plan.
    world.pilgrims = [{ ...AHMED, lastName: null }, FATIMA];

    await expect(run('rebuild')).rejects.toThrow();

    expect(writes).toEqual([]);
    expect(world.placed).toEqual({ ahmed: 'r1' });
  });
});

describe('"Alleen pelgrims zonder kamer"', () => {
  it('[11] keeps a move by hand and places only the new booking', async () => {
    await run('rebuild');
    world.placed.fatima = 'r4';
    const before = { ...world.placed };
    world.pilgrims.push({ id: 'new', booking: 'B2' });
    writes.length = 0;
    insertMock.mockClear();

    const outcome = await run('unplaced_only');

    expect(writes).toEqual(['insert']);
    expect(insertMock).toHaveBeenCalledWith(['new']);
    expect(world.placed).toEqual({ ...before, new: 'r3' });
    expect(outcome).toMatchObject({ success: true, assignedPilgrims: 1 });
  });

  it('[13] puts an added person beside the roommate they chose', async () => {
    world.pilgrims = [AHMED, YOUSSEF];
    await run('rebuild');
    world.pilgrims.push(FATIMA);

    await run('unplaced_only');

    expect(world.placed.fatima).toBe(world.placed.ahmed);
    expect(world.placed.youssef).not.toBe(world.placed.ahmed);
    expect(genderMock).toHaveBeenLastCalledWith(world.placed.ahmed, 'Mixed');
  });

  it('writes the gender only of a room that gained a pilgrim', async () => {
    world.guideRooms = ['r4'];
    world.placed = { ahmed: 'r1', youssef: 'r2', khadija: 'r2' };

    await run('unplaced_only');

    // r2 has occupants, r3 is empty and r4 holds a guide: none of them is touched.
    expect(genderMock.mock.calls).toEqual([['r1', 'Mixed']]);
  });

  it('[13] gives an added person a free room when the chosen room is full', async () => {
    world.pilgrims = [AHMED, YOUSSEF, FATIMA];
    world.placed = { ahmed: 'r1', youssef: 'r1' };

    await run('unplaced_only');

    expect(world.placed).toMatchObject({ ahmed: 'r1', youssef: 'r1', fatima: 'r2' });
  });

  it('lets a baby follow the main booker who already has a room', async () => {
    world.placed = { youssef: 'r1', khadija: 'r1', ahmed: 'r2', fatima: 'r2' };
    world.pilgrims.push({ id: 'baby', booking: 'B1', roomType: null });

    await run('unplaced_only');

    expect(world.placed.baby).toBe('r2');
  });

  it('leaves guide rooms and who is in them alone', async () => {
    world.guideRooms = ['r1'];
    world.placed = { ahmed: 'r1' };
    world.pilgrims = [AHMED, FATIMA];

    await run('unplaced_only');

    expect(world.placed).toEqual({ ahmed: 'r1', fatima: 'r2' });
    expect(insertMock).toHaveBeenCalledWith(['fatima']);
  });

  it('replaces the unplaced reasons with those of this run', async () => {
    world.rooms = [{ id: 'r1', hotel: HOTEL }];
    world.placed = { ahmed: 'r1', fatima: 'r1' };

    const outcome = await run('unplaced_only');

    expect(reasonsMock.mock.calls).toEqual([[['khadija', 'youssef']]]);
    expect(outcome.unassignedPilgrims.sort()).toEqual(['khadija', 'youssef']);
    expect(world.placed).toEqual({ ahmed: 'r1', fatima: 'r1' });
  });

  it('writes no assignment when everybody has a room, and clears the reasons', async () => {
    await run('rebuild');
    writes.length = 0;
    reasonsMock.mockClear();

    await run('unplaced_only');

    expect(writes).toEqual([]);
    expect(reasonsMock).toHaveBeenCalledWith([]);
  });

  it('deletes nothing on a trip without pilgrims', async () => {
    world.pilgrims = [];

    const outcome = await run('unplaced_only');

    expect(writes).toEqual([]);
    expect(outcome).toMatchObject({ success: true, assignedPilgrims: 0 });
  });
});

describe('"Alleen pelgrims zonder kamer" in a stay with an upgrade hotel', () => {
  beforeEach(() => {
    world.hotels = [
      { id: HOTEL, upgrade_of_id: null },
      { id: UPGRADE, upgrade_of_id: HOTEL },
    ];
    world.rooms.push({ id: 'u1', hotel: UPGRADE }, { id: 'u2', hotel: UPGRADE });
  });

  it('places nobody who was deliberately placed in the other hotel', async () => {
    world.placed = { ahmed: 'u1' };
    world.confirmed = ['ahmed'];

    await run('unplaced_only');

    expect(world.placed.ahmed).toBe('u1');
    expect(insertMock).toHaveBeenCalledWith(['fatima', 'khadija', 'youssef']);
  });

  it('places nobody who has a room in the other hotel without a confirmation', async () => {
    world.placed = { ahmed: 'u1' };

    await run('unplaced_only');

    expect(world.placed.ahmed).toBe('u1');
  });

  it('places only who booked this hotel, beside a roommate who was moved here', async () => {
    world.pilgrims = [AHMED, { ...FATIMA, hotel: UPGRADE }, YOUSSEF];
    world.placed = { ahmed: 'u2' };
    world.confirmed = ['ahmed'];

    await run('unplaced_only', UPGRADE);

    expect(world.placed).toEqual({ ahmed: 'u2', fatima: 'u2' });
  });
});
