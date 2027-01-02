import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fixedRoomsTrips } from './trips-table';

/**
 * Card #803: a stay with an upgrade hotel. The fake database below keeps the room assignments
 * between runs and derives `trip_pilgrim_stays` from them the way the backend does, so runs of
 * both hotels, and repeated runs, behave as they would against the real tables.
 */

const TRIP_ID = 'trip-1';
const VOCO = 'voco';
const ADDRESS = 'address';
const TRIPLE = '3-persoons';
const DOUBLE = '2-persoons';
const TRIPLE_BEDS = 3;
const PLACES: Record<string, number> = { [TRIPLE]: TRIPLE_BEDS, [DOUBLE]: 2 };

interface PilgrimFixture {
  id: string;
  booking: string;
  gender?: 'male' | 'female';
  /** null = no bed (baby). */
  roomType?: string | null;
  /** Booked hotel; VOCO when the pilgrim has no upgrade. */
  hotel?: string;
  together?: boolean;
}

interface RoomFixture {
  id: string;
  hotel: string;
  type: string;
}

interface Placement {
  room: string;
  confirmed?: boolean;
}

interface World {
  hotels: Array<{ id: string; upgrade_of_id: string | null }>;
  rooms: RoomFixture[];
  pilgrims: PilgrimFixture[];
  guideRooms: string[];
  /** `${pilgrim id}@${room id}` -> placement */
  placed: Map<string, Placement & { pilgrim: string }>;
  staysDeployed: boolean;
}

const world: World = {
  hotels: [],
  rooms: [],
  pilgrims: [],
  guideRooms: [],
  placed: new Map(),
  staysDeployed: true,
};

const reasonsByHotel = new Map<string, Array<{ pilgrim_id: string; reason: string }>>();
const genderByRoom = new Map<string, unknown>();
const staysRpcMock = vi.fn();

function ok(data: unknown) {
  return Promise.resolve({ data, error: null });
}

function place(pilgrim: string, room: string, confirmed = false): void {
  world.placed.set(`${pilgrim}@${room}`, { pilgrim, room, confirmed });
}

function hotelOfRoom(roomId: string): string {
  return world.rooms.find((room) => room.id === roomId)?.hotel ?? '';
}

function stayRows() {
  return world.pilgrims.map((pilgrim) => {
    const booked = pilgrim.hotel ?? VOCO;
    const placement = [...world.placed.values()].find((entry) => entry.pilgrim === pilgrim.id);
    return {
      pilgrim_id: pilgrim.id,
      stay_accommodation_id: VOCO,
      booked_accommodation_id: booked,
      actual_accommodation_id: placement ? hotelOfRoom(placement.room) : booked,
      has_bed: pilgrim.roomType !== null,
      other_hotel_confirmed: placement?.confirmed ?? false,
    };
  });
}

function assignmentRows(filter: (entry: { pilgrim: string; room: string }) => boolean) {
  return [...world.placed.values()]
    .filter(filter)
    .map((entry) => ({ pilgrim_id: entry.pilgrim, room_availability_id: entry.room }));
}

function deleteAssignments(roomIds: string[], keep: string[]) {
  for (const [key, entry] of world.placed) {
    if (roomIds.includes(entry.room) && !keep.includes(entry.pilgrim)) {
      world.placed.delete(key);
    }
  }
}

function makeRoomAvailabilityTable() {
  return {
    select: () => ({
      eq: (_column: string, hotel: string) =>
        ok(
          world.rooms
            .filter((room) => room.hotel === hotel)
            .map((room) => ({
              id: room.id,
              room_number: room.id,
              room_type: room.type,
              gender_type: null,
              accommodation_id: hotel,
            })),
        ),
    }),
    update: (patch: Record<string, unknown>) => ({
      eq: (_column: string, roomId: string) => {
        genderByRoom.set(roomId, patch.gender_type);
        return ok(null);
      },
    }),
  };
}

function makeRoomAssignmentsTable() {
  return {
    delete: () => ({
      in: (_column: string, roomIds: string[]) => {
        const all = {
          not: (_pilgrimColumn: string, _operator: string, list: string) => {
            deleteAssignments(roomIds, list.slice(1, -1).split(','));
            return ok(null);
          },
          then: (resolve: (value: unknown) => unknown) => {
            deleteAssignments(roomIds, []);
            return ok(null).then(resolve);
          },
        };
        return all;
      },
    }),
    insert: (rows: Array<{ pilgrim_id: string; room_availability_id: string }>) => {
      rows.forEach((row) => place(row.pilgrim_id, row.room_availability_id));
      return ok(null);
    },
    select: () => ({
      eq: (_column: string, hotel: string) =>
        ok(assignmentRows((entry) => hotelOfRoom(entry.room) === hotel)),
      in: (_column: string, roomIds: string[]) =>
        ok(assignmentRows((entry) => roomIds.includes(entry.room))),
    }),
  };
}

function makeRoomGuideAssignmentsTable() {
  return {
    select: () => ({
      eq: (_column: string, hotel: string) =>
        ok(
          world.guideRooms
            .filter((room) => hotelOfRoom(room) === hotel)
            .map((room) => ({ room_availability_id: room, guide: { gender: 'male' } })),
        ),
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
            room_type_booked: pilgrim.roomType === undefined ? TRIPLE : pilgrim.roomType,
            co_bookers_together: pilgrim.together ?? true,
            pilgrims: {
              id: pilgrim.id,
              first_name: pilgrim.id,
              last_name: 'Test',
              gender: pilgrim.gender ?? 'male',
            },
          })),
        ),
    }),
  };
}

const TABLES: Record<string, () => unknown> = {
  // Card #865: nobody chose a room.
  booking_pilgrims: () => ({ select: () => ({ eq: () => ok([]) }) }),
  room_availability: makeRoomAvailabilityTable,
  room_assignments: makeRoomAssignmentsTable,
  room_guide_assignments: makeRoomGuideAssignmentsTable,
  room_organizer_assignments: makeRoomGuideAssignmentsTable,
  trip_pilgrims: makeTripPilgrimsTable,
  trips: () => fixedRoomsTrips,
  trip_accommodations: () => ({ select: () => ({ eq: () => ok(world.hotels) }) }),
  room_type_counts: () => ({
    select: () => ({
      eq: () => ok(Object.entries(PLACES).map(([room_type, places]) => ({ room_type, places }))),
    }),
  }),
};

function rpc(name: string, args: Record<string, unknown>) {
  if (name === 'trip_pilgrim_stays') {
    staysRpcMock(args);
    return { eq: () => ok(world.staysDeployed ? stayRows() : []) };
  }
  reasonsByHotel.set(
    args.p_accommodation_id as string,
    args.p_reasons as Array<{ pilgrim_id: string; reason: string }>,
  );
  return ok(null);
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: (table: string) => TABLES[table](), rpc }),
}));

const { fetchKeptPilgrims, performAutomaticRoomAssignment } =
  await import('@/lib/services/room-assignment/room-assignment-service');

function setup(overrides: Partial<World>): void {
  Object.assign(world, {
    hotels: [
      { id: VOCO, upgrade_of_id: null },
      { id: ADDRESS, upgrade_of_id: VOCO },
    ],
    rooms: [VOCO, ADDRESS].flatMap((hotel) =>
      Array.from({ length: TRIPLE_BEDS }, (_, index) => index + 1).map((number) => ({
        id: `${hotel}-${number}`,
        hotel,
        type: TRIPLE,
      })),
    ),
    pilgrims: [],
    guideRooms: [],
    placed: new Map(),
    staysDeployed: true,
    ...overrides,
  });
}

const run = (hotel: string) =>
  performAutomaticRoomAssignment({ accommodationId: hotel, tripId: TRIP_ID, assignedBy: 'user-1' });

async function runBoth(): Promise<void> {
  await run(VOCO);
  await run(ADDRESS);
}

/** pilgrim id -> the rooms the pilgrim lies in, over both hotels. */
function roomsByPilgrim(): Record<string, string[]> {
  return Object.fromEntries(
    world.pilgrims.map((pilgrim) => [
      pilgrim.id,
      [...world.placed.values()]
        .filter((entry) => entry.pilgrim === pilgrim.id)
        .map((entry) => entry.room)
        .sort(),
    ]),
  );
}

const SPLIT: PilgrimFixture[] = [
  { id: 'a', booking: 'B1', hotel: ADDRESS },
  { id: 'b', booking: 'B1' },
  { id: 'c', booking: 'B1' },
];

beforeEach(() => {
  reasonsByHotel.clear();
  genderByRoom.clear();
  staysRpcMock.mockReset();
});

describe('automatic room assignment with an upgrade hotel', () => {
  it('booking of 3 with 1 upgrade: A alone in The Address, B and C together in VOCO', async () => {
    setup({ pilgrims: SPLIT });

    await runBoth();

    expect(roomsByPilgrim()).toEqual({ a: ['address-1'], b: ['voco-1'], c: ['voco-1'] });
    expect(staysRpcMock).toHaveBeenCalledWith({ p_trip_id: TRIP_ID });
  });

  it('places the baby of a split booking in the hotel of the main booker only', async () => {
    setup({ pilgrims: [...SPLIT, { id: 'baby', booking: 'B1', roomType: null, hotel: ADDRESS }] });

    await runBoth();

    expect(roomsByPilgrim().baby).toEqual(['address-1']);
  });

  it('keeps a whole upgraded booking together in The Address and out of VOCO', async () => {
    setup({ pilgrims: SPLIT.map((pilgrim) => ({ ...pilgrim, hotel: ADDRESS })) });

    await runBoth();

    expect(roomsByPilgrim()).toEqual({ a: ['address-1'], b: ['address-1'], c: ['address-1'] });
  });

  it('lets the baby of two upgraded adults follow to The Address', async () => {
    setup({
      pilgrims: [
        { id: 'a', booking: 'B1', hotel: ADDRESS },
        { id: 'b', booking: 'B1', hotel: ADDRESS },
        { id: 'baby', booking: 'B1', roomType: null, hotel: ADDRESS },
      ],
    });

    await runBoth();

    expect(roomsByPilgrim()).toEqual({
      a: ['address-1'],
      b: ['address-1'],
      baby: ['address-1'],
    });
  });

  it('reads the booked hotels again before the insert', async () => {
    setup({ pilgrims: SPLIT.map(({ id, booking }) => ({ id, booking })) });
    // The upgrade of `b` is assigned while the run is busy.
    staysRpcMock
      .mockImplementationOnce(() => {})
      .mockImplementationOnce(() => {
        world.pilgrims[1].hotel = ADDRESS;
      });

    await run(VOCO);

    expect(roomsByPilgrim().b).toEqual([]);
    expect(roomsByPilgrim().a).toHaveLength(1);
  });

  it('gives the same result when both hotels are run again', async () => {
    setup({ pilgrims: [...SPLIT, { id: 'baby', booking: 'B1', roomType: null, hotel: ADDRESS }] });
    await runBoth();
    const first = roomsByPilgrim();

    await runBoth();

    expect(roomsByPilgrim()).toEqual(first);
  });

  it('gives a second solo upgrade pilgrim an own room when "samenreizen" is on', async () => {
    setup({ pilgrims: [...SPLIT, { id: 'x', booking: 'X1', hotel: ADDRESS }] });

    await runBoth();

    const rooms = roomsByPilgrim();
    expect(rooms.a).toHaveLength(1);
    expect(rooms.x).toHaveLength(1);
    expect(rooms.x).not.toEqual(rooms.a);
  });

  it('falls back to the whole trip when the backend returns no stays', async () => {
    setup({ pilgrims: SPLIT, staysDeployed: false });

    await run(ADDRESS);

    expect(roomsByPilgrim()).toEqual({ a: ['address-1'], b: ['address-1'], c: ['address-1'] });
  });
});

describe('a booked room type that the hotel does not have', () => {
  beforeEach(() => {
    setup({ pilgrims: SPLIT });
    world.rooms = world.rooms.map((room) =>
      room.hotel === ADDRESS ? { ...room, type: DOUBLE } : room,
    );
  });

  it('leaves the pilgrim unplaced and says why', async () => {
    await runBoth();

    expect(roomsByPilgrim().a).toEqual([]);
    expect(reasonsByHotel.get(ADDRESS)).toEqual([
      {
        pilgrim_id: 'a',
        reason:
          'Dit hotel heeft geen kamers van het geboekte kamertype. Voeg zo’n kamer toe of wijs handmatig een kamer toe.',
      },
    ]);
  });

  it('keeps the usual reason when the hotel has the type but it is full', async () => {
    world.rooms.push({ id: 'address-9', hotel: ADDRESS, type: TRIPLE });
    world.pilgrims = [
      ...world.pilgrims,
      ...['x', 'y', 'z'].map((id) => ({ id, booking: 'X1', hotel: ADDRESS })),
    ];

    await run(ADDRESS);

    expect(reasonsByHotel.get(ADDRESS)?.[0]?.reason).toContain('Geen 3-persoons meer beschikbaar.');
  });
});

describe('a pilgrim deliberately placed in another hotel than booked', () => {
  // d booked VOCO and was placed by hand, with the confirmation, in The Address.
  const D: PilgrimFixture = { id: 'd', booking: 'D1' };

  function setupDeviation(pilgrims: PilgrimFixture[] = [], together?: boolean): void {
    setup({ pilgrims: [{ ...D, together }, ...pilgrims] });
    place('d', 'address-2', true);
  }

  it('takes the baby of a kept main booker into the same room', async () => {
    setupDeviation([{ id: 'baby', booking: 'D1', roomType: null, hotel: ADDRESS }]);

    await runBoth();
    await runBoth();

    expect(roomsByPilgrim()).toEqual({ d: ['address-2'], baby: ['address-2'] });
  });

  it('is kept by a new run of both hotels and not placed again in VOCO', async () => {
    setupDeviation(SPLIT);

    await runBoth();
    await runBoth();

    expect(roomsByPilgrim()).toEqual({
      a: ['address-1'],
      b: ['voco-1'],
      c: ['voco-1'],
      d: ['address-2'],
    });
    expect([...world.placed.values()].find((entry) => entry.pilgrim === 'd')?.confirmed).toBe(true);
    expect(reasonsByHotel.get(VOCO)).toEqual([]);
  });

  it('is named for the confirmation dialog of either hotel', async () => {
    setupDeviation(SPLIT);

    for (const hotel of [VOCO, ADDRESS]) {
      await expect(fetchKeptPilgrims(hotel, TRIP_ID)).resolves.toEqual([
        {
          pilgrimId: 'd',
          firstName: 'd',
          lastName: 'Test',
          bookedAccommodationId: VOCO,
          actualAccommodationId: ADDRESS,
        },
      ]);
    }
  });

  it('counts the bed as taken and keeps the other beds of the room available', async () => {
    const others = ['x', 'y', 'z'].map((id) => ({
      id,
      booking: `B-${id}`,
      hotel: ADDRESS,
      together: false,
    }));
    setupDeviation(others, false);
    world.rooms = world.rooms.filter((room) => room.hotel === VOCO || room.id === 'address-2');

    await run(ADDRESS);

    const rooms = roomsByPilgrim();
    expect([rooms.x, rooms.y, rooms.z].filter((entry) => entry.length === 1)).toHaveLength(2);
    expect(assignmentRows((entry) => entry.room === 'address-2')).toHaveLength(TRIPLE_BEDS);
    expect(genderByRoom.get('address-2')).toBe('Male');
  });

  it('locks the gender of the room the pilgrim is in', async () => {
    setup({
      pilgrims: [
        { ...D, together: false },
        { id: 'w', booking: 'W1', hotel: ADDRESS, gender: 'female', together: false },
      ],
    });
    place('d', 'address-2', true);
    world.rooms = world.rooms.filter((room) => room.id === 'address-2');

    await run(ADDRESS);

    expect(roomsByPilgrim().w).toEqual([]);
  });

  it('keeps the room to its own booking when "samenreizen" is on', async () => {
    setupDeviation([{ id: 'x', booking: 'X1', hotel: ADDRESS }]);

    await run(ADDRESS);

    expect(roomsByPilgrim().x).toEqual(['address-1']);
  });

  it('clears other manual placements, as today', async () => {
    setup({ pilgrims: SPLIT });
    place('b', 'voco-3');

    await runBoth();

    expect(roomsByPilgrim().b).toEqual(['voco-1']);
  });
});

describe('automatic room assignment on a trip with one hotel per city', () => {
  beforeEach(() => {
    setup({
      hotels: [
        { id: VOCO, upgrade_of_id: null },
        { id: 'medina', upgrade_of_id: null },
      ],
      pilgrims: SPLIT.map(({ id, booking }) => ({ id, booking })),
      guideRooms: ['voco-1'],
    });
    place('guide-mate', 'voco-1');
  });

  it('places everybody, leaves the guide room alone and never asks for stays', async () => {
    await run(VOCO);

    expect(roomsByPilgrim()).toEqual({ a: ['voco-2'], b: ['voco-2'], c: ['voco-2'] });
    expect(assignmentRows((entry) => entry.room === 'voco-1')).toHaveLength(1);
    expect(staysRpcMock).not.toHaveBeenCalled();
  });
});
