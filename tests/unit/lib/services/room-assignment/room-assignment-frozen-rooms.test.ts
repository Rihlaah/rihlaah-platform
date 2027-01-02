import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fixedRoomsTrips } from './trips-table';

/**
 * Card #680: the automatic assignment wipes and rewrites real room assignments, so a room that
 * holds a guide is frozen: not wiped, not offered to the matcher, its pilgrims not re-placed, and
 * its `gender_type` derived from guides + pilgrims instead of reset. With no guide anywhere the
 * run must behave exactly as before.
 */

const ACCOMMODATION_ID = 'accom-1';
const TRIP_ID = 'trip-1';
const TRIPLE = '3-persoons';
const DOUBLE = '2-persoons';

interface RoomFixture {
  id: string;
  room_number: string;
  room_type: string;
}

interface PilgrimFixture {
  id: string;
  booking: string;
  gender: 'male' | 'female';
  roomType: string | null;
}

interface GuideRoomFixture {
  roomId: string;
  guideGender: string | null;
}

interface World {
  rooms: RoomFixture[];
  pilgrims: PilgrimFixture[];
  guideRooms: GuideRoomFixture[];
  /** Rooms with an Organisator (app). */
  organizerRooms: string[];
  /** pilgrim id -> room id, the assignments that exist before the run */
  placed: Record<string, string>;
}

const world: World = { rooms: [], pilgrims: [], guideRooms: [], organizerRooms: [], placed: {} };

const deleteInMock = vi.fn();
const insertAssignmentsMock = vi.fn();
const updateGenderTypeMock = vi.fn();
const guideRoomsEqMock = vi.fn();
const occupantsInMock = vi.fn();
const rpcMock = vi.fn((_name: string, _args: unknown) => Promise.resolve({ error: null }));

function ok(data: unknown) {
  return Promise.resolve({ data, error: null });
}

function makeRoomAvailabilityTable() {
  return {
    select: () => ({
      eq: () =>
        ok(
          world.rooms.map((room) => ({
            ...room,
            gender_type: null,
            accommodation_id: ACCOMMODATION_ID,
          })),
        ),
    }),
    update: (patch: Record<string, unknown>) => ({
      eq: (_column: string, roomId: string) => {
        updateGenderTypeMock(patch.gender_type, roomId);
        return ok(null);
      },
    }),
  };
}

function makeRoomAssignmentsTable() {
  return {
    delete: () => ({
      in: (_column: string, roomIds: string[]) => {
        deleteInMock(roomIds);
        return ok(null);
      },
    }),
    insert: (inserted: unknown) => {
      insertAssignmentsMock(inserted);
      return ok(null);
    },
    select: (columns: string) => ({
      // Who has a room in the hotel now: this world has one hotel.
      eq: () =>
        ok(
          Object.entries(world.placed).map(([pilgrim_id, room_availability_id]) => ({
            pilgrim_id,
            room_availability_id,
          })),
        ),
      in: (_column: string, roomIds: string[]) => {
        // Card #866: `*` is the copy a rebuild takes of the rows it is about to delete.
        if (columns !== '*') {
          occupantsInMock(roomIds);
        }
        const rows = Object.entries(world.placed)
          .filter(([, roomId]) => roomIds.includes(roomId))
          .map(([pilgrim_id, room_availability_id]) => ({ pilgrim_id, room_availability_id }));
        return ok(rows);
      },
    }),
  };
}

function makeRoomGuideAssignmentsTable() {
  return {
    select: () => ({
      eq: (column: string, value: string) => {
        guideRoomsEqMock(column, value);
        return ok(
          world.guideRooms.map((guideRoom) => ({
            room_availability_id: guideRoom.roomId,
            guide: { gender: guideRoom.guideGender },
          })),
        );
      },
    }),
  };
}

function makeTripPilgrimsTable() {
  return {
    select: () => ({
      eq: () =>
        ok(
          world.pilgrims.map((pilgrim) => ({
            pilgrim_id: pilgrim.id,
            booking_number: pilgrim.booking,
            room_type_booked: pilgrim.roomType,
            co_bookers_together: true,
            pilgrims: {
              id: pilgrim.id,
              first_name: pilgrim.id,
              last_name: 'Test',
              gender: pilgrim.gender,
            },
          })),
        ),
    }),
  };
}

function makeRoomTypeCountsTable() {
  return {
    select: () => ({
      eq: () =>
        ok([
          { room_type: TRIPLE, places: 3 },
          { room_type: DOUBLE, places: 2 },
        ]),
    }),
  };
}

function makeRoomOrganizerAssignmentsTable() {
  return {
    select: () => ({
      eq: () => ok(world.organizerRooms.map((room_availability_id) => ({ room_availability_id }))),
    }),
  };
}

const TABLES: Record<string, () => unknown> = {
  room_organizer_assignments: makeRoomOrganizerAssignmentsTable,
  // Card #865: nobody chose a room.
  booking_pilgrims: () => ({ select: () => ({ eq: () => ok([]) }) }),
  // Card #803: no hotel of the trip is an upgrade hotel, so nothing is filtered.
  trip_accommodations: () => ({ select: () => ({ eq: () => ok([]) }) }),
  room_availability: makeRoomAvailabilityTable,
  room_assignments: makeRoomAssignmentsTable,
  room_guide_assignments: makeRoomGuideAssignmentsTable,
  trip_pilgrims: makeTripPilgrimsTable,
  trips: () => fixedRoomsTrips,
  room_type_counts: makeRoomTypeCountsTable,
};

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      const build = TABLES[table];
      if (!build) {
        throw new Error(`Unexpected table in test: ${table}`);
      }
      return build();
    },
    rpc: rpcMock,
  }),
}));

const { performAutomaticRoomAssignment } =
  await import('@/lib/services/room-assignment/room-assignment-service');

const run = () =>
  performAutomaticRoomAssignment({
    accommodationId: ACCOMMODATION_ID,
    tripId: TRIP_ID,
    assignedBy: 'user-1',
  });

function pilgrim(
  id: string,
  booking: string,
  gender: 'male' | 'female',
  roomType: string | null = DOUBLE,
): PilgrimFixture {
  return { id, booking, gender, roomType };
}

function insertedRows(): Array<{ pilgrim_id: string; room_availability_id: string }> {
  return insertAssignmentsMock.mock.calls.flatMap(([rows]) => rows as never[]);
}

function genderTypeWrittenTo(roomId: string): unknown[] {
  return updateGenderTypeMock.mock.calls
    .filter(([, writtenRoomId]) => writtenRoomId === roomId)
    .map(([genderType]) => genderType);
}

function reasonedPilgrimIds(): string[] {
  const call = rpcMock.mock.calls.find(
    ([name]) => name === 'rpc_replace_unassigned_pilgrim_reasons',
  );
  const args = call?.[1] as { p_reasons: Array<{ pilgrim_id: string }> };
  return args.p_reasons.map((reason) => reason.pilgrim_id);
}

/** Room 101 (triple) holds a guide and pilgrim p1; rooms 102 and 103 are free doubles. */
function guideRoomWorld(): void {
  world.rooms = [
    { id: 'r1', room_number: '101', room_type: TRIPLE },
    { id: 'r2', room_number: '102', room_type: DOUBLE },
    { id: 'r3', room_number: '103', room_type: DOUBLE },
  ];
  world.pilgrims = [
    pilgrim('p1', 'BK-A', 'male', TRIPLE),
    pilgrim('p2', 'BK-B', 'female'),
    pilgrim('p3', 'BK-B', 'female'),
    pilgrim('p4', 'BK-C', 'male'),
    pilgrim('p5', 'BK-C', 'male'),
  ];
  world.guideRooms = [{ roomId: 'r1', guideGender: 'male' }];
  world.placed = { p1: 'r1' };
}

beforeEach(() => {
  world.rooms = [];
  world.pilgrims = [];
  world.guideRooms = [];
  world.organizerRooms = [];
  world.placed = {};
  deleteInMock.mockClear();
  insertAssignmentsMock.mockClear();
  updateGenderTypeMock.mockClear();
  guideRoomsEqMock.mockClear();
  occupantsInMock.mockClear();
  rpcMock.mockClear();
});

describe('automatic assignment with a guide in a room', () => {
  beforeEach(guideRoomWorld);

  it('looks up the guide rooms of the accommodation before it wipes anything', async () => {
    await run();

    expect(guideRoomsEqMock).toHaveBeenCalledWith(
      'room_availability.accommodation_id',
      ACCOMMODATION_ID,
    );
    expect(guideRoomsEqMock.mock.invocationCallOrder[0]).toBeLessThan(
      deleteInMock.mock.invocationCallOrder[0],
    );
  });

  it('wipes the pilgrim assignments of every room except the frozen one', async () => {
    await run();

    expect(deleteInMock).toHaveBeenCalledTimes(1);
    expect(deleteInMock).toHaveBeenCalledWith(['r2', 'r3']);
  });

  it('never wipes anything when every room holds a guide', async () => {
    world.guideRooms = world.rooms.map((room) => ({ roomId: room.id, guideGender: 'male' }));

    await run();

    expect(deleteInMock).not.toHaveBeenCalled();
  });

  it('keeps the pilgrim of the frozen room: it is not placed again', async () => {
    await run();

    expect(insertedRows().map((row) => row.pilgrim_id)).not.toContain('p1');
  });

  it('does not offer the frozen room to the matcher: it is not refilled', async () => {
    await run();

    const placedInFrozenRoom = insertedRows().filter((row) => row.room_availability_id === 'r1');
    expect(placedInFrozenRoom).toEqual([]);
  });

  it('places the other pilgrims in the free rooms as before', async () => {
    const outcome = await run();

    const roomByPilgrim = new Map(
      insertedRows().map((row) => [row.pilgrim_id, row.room_availability_id]),
    );
    expect([...roomByPilgrim.keys()].sort()).toEqual(['p2', 'p3', 'p4', 'p5']);
    expect(roomByPilgrim.get('p2')).toBe(roomByPilgrim.get('p3'));
    expect(roomByPilgrim.get('p4')).toBe(roomByPilgrim.get('p5'));
    expect(outcome).toMatchObject({ success: true, assignedPilgrims: 4, unassignedPilgrims: [] });
  });

  it('derives the gender_type of the frozen room from the guide and its pilgrims', async () => {
    await run();

    expect(genderTypeWrittenTo('r1')).toEqual(['Male']);
  });

  it('writes the gender_type of the free rooms from the matcher, as before', async () => {
    await run();

    expect(genderTypeWrittenTo('r2').concat(genderTypeWrittenTo('r3')).sort()).toEqual([
      'Female',
      'Male',
    ]);
  });

  it('gives a pilgrim of the frozen room no unplaced reason', async () => {
    world.rooms = [{ id: 'r1', room_number: '101', room_type: TRIPLE }];
    world.pilgrims = [pilgrim('p1', 'BK-A', 'male', TRIPLE), pilgrim('p9', 'BK-Z', 'male')];

    const outcome = await run();

    expect(reasonedPilgrimIds()).toEqual(['p9']);
    expect(outcome.unassignedPilgrims).toEqual(['p9']);
  });

  it('does not re-place a baby that already sits in the frozen room', async () => {
    world.pilgrims.push(pilgrim('baby', 'BK-A', 'female', null));
    world.placed.baby = 'r1';

    await run();

    expect(insertedRows().map((row) => row.pilgrim_id)).not.toContain('baby');
  });

  it('reads the occupants of the frozen rooms only', async () => {
    await run();

    expect(occupantsInMock).toHaveBeenCalledTimes(1);
    expect(occupantsInMock).toHaveBeenCalledWith(['r1']);
  });
});

describe('automatic assignment with an Organisator (app) in a room (#869)', () => {
  beforeEach(() => {
    guideRoomWorld();
    world.guideRooms = [];
    world.organizerRooms = ['r1'];
  });

  it('neither wipes nor refills the room of that person', async () => {
    await run();

    expect(deleteInMock).toHaveBeenCalledWith(['r2', 'r3']);
    expect(insertedRows().filter((row) => row.room_availability_id === 'r1')).toEqual([]);
    expect(insertedRows().map((row) => row.pilgrim_id)).not.toContain('p1');
  });
});

describe('gender_type of a frozen room', () => {
  beforeEach(guideRoomWorld);

  it.each([
    ['a female guide with a male pilgrim', 'female', 'Mixed'],
    ['a male guide with a male pilgrim', 'male', 'Male'],
    ['a guide of gender other with a male pilgrim', 'other', 'Male'],
    ['a guide without gender with a male pilgrim', null, 'Male'],
  ])('is derived for %s', async (_label, guideGender, expected) => {
    world.guideRooms = [{ roomId: 'r1', guideGender }];

    await run();

    expect(genderTypeWrittenTo('r1')).toEqual([expected]);
  });

  it('is left unchanged when nobody in the room has a known gender', async () => {
    world.guideRooms = [{ roomId: 'r1', guideGender: 'other' }];
    delete world.placed.p1;

    await run();

    expect(genderTypeWrittenTo('r1')).toEqual([]);
  });

  it('ignores a bedless pilgrim: a baby follows the room of its booking', async () => {
    world.pilgrims.push(pilgrim('baby', 'BK-A', 'female', null));
    world.placed.baby = 'r1';

    await run();

    expect(genderTypeWrittenTo('r1')).toEqual(['Male']);
  });
});

describe('automatic assignment without any guide in a room', () => {
  beforeEach(() => {
    guideRoomWorld();
    world.guideRooms = [];
    world.placed = {};
  });

  it('wipes every room of the accommodation, as before', async () => {
    await run();

    expect(deleteInMock).toHaveBeenCalledWith(['r1', 'r2', 'r3']);
  });

  it('reads no occupants: nothing is frozen', async () => {
    await run();

    expect(occupantsInMock).not.toHaveBeenCalled();
  });

  it('offers every room to the matcher and writes a gender_type for each, as before', async () => {
    await run();

    const writtenRoomIds = updateGenderTypeMock.mock.calls.map(([, roomId]) => roomId).sort();
    expect(writtenRoomIds).toEqual(['r1', 'r2', 'r3']);
  });

  it('places every pilgrim, exactly like the matcher alone would', async () => {
    const outcome = await run();

    expect(
      insertedRows()
        .map((row) => row.pilgrim_id)
        .sort(),
    ).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);
    expect(outcome).toMatchObject({
      success: true,
      assignedPilgrims: 5,
      unassignedPilgrims: [],
      rooms: ['r1', 'r2', 'r3'],
    });
  });
});
