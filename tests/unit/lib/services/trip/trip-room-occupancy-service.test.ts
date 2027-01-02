import { beforeEach, describe, expect, it, vi } from 'vitest';

const TRIP_ID = 'trip-1';
const ACCOMMODATION_ID = 'acc-1';
const TRIPLE = '3-persoons';
const DOUBLE = '2-persoons';

interface Rows {
  rooms: Array<{ id: string; room_number: string; room_type: string }>;
  pilgrimAssignmentRoomIds: string[];
  guideAssignmentRoomIds: string[];
  organizerAssignmentRoomIds: string[];
}

const rows: Rows = {
  rooms: [],
  pilgrimAssignmentRoomIds: [],
  guideAssignmentRoomIds: [],
  organizerAssignmentRoomIds: [],
};
const inMock = vi.fn();

interface FakeQuery extends Promise<{ data: unknown; error: null }> {
  eq: () => FakeQuery;
  in: (column: string, values: string[]) => FakeQuery;
  order: () => FakeQuery;
}

function queryable(data: unknown): FakeQuery {
  const builder: FakeQuery = Object.assign(Promise.resolve({ data, error: null }), {
    eq: () => builder,
    in: (column: string, values: string[]) => {
      inMock(column, values);
      return builder;
    },
    order: () => builder,
  });
  return builder;
}

function roomIdRows(roomIds: string[]) {
  return roomIds.map((room_availability_id) => ({ room_availability_id }));
}

const TABLE_DATA: Record<string, () => unknown> = {
  trip_accommodations: () => [{ id: ACCOMMODATION_ID, hotel_name: 'Hilton' }],
  room_availability: () =>
    rows.rooms.map((room) => ({ ...room, accommodation_id: ACCOMMODATION_ID })),
  room_type_counts: () => [
    { accommodation_id: ACCOMMODATION_ID, room_type: TRIPLE, places: 3 },
    { accommodation_id: ACCOMMODATION_ID, room_type: DOUBLE, places: 2 },
  ],
  room_assignments: () => roomIdRows(rows.pilgrimAssignmentRoomIds),
  room_guide_assignments: () => roomIdRows(rows.guideAssignmentRoomIds),
  room_organizer_assignments: () => roomIdRows(rows.organizerAssignmentRoomIds),
};

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => ({ select: () => queryable(TABLE_DATA[table]()) }),
  }),
}));

const { getRoomOccupancyForTrip } = await import('@/lib/services/trip/trip-room-occupancy-service');

/** room_assignments, room_guide_assignments and room_organizer_assignments. */
const PLACEMENT_TABLES = 3;

async function occupancyOfFirstRoom() {
  const accommodations = await getRoomOccupancyForTrip(TRIP_ID);
  const [accommodation] = accommodations ?? [];
  return { accommodation, room: accommodation.room_types[0].rooms[0] };
}

beforeEach(() => {
  rows.rooms = [{ id: 'room-1', room_number: '101', room_type: TRIPLE }];
  rows.pilgrimAssignmentRoomIds = [];
  rows.guideAssignmentRoomIds = [];
  rows.organizerAssignmentRoomIds = [];
  inMock.mockClear();
});

describe('getRoomOccupancyForTrip', () => {
  it('counts only the pilgrim assignments when no guide is placed', async () => {
    rows.pilgrimAssignmentRoomIds = ['room-1', 'room-1'];

    const { accommodation, room } = await occupancyOfFirstRoom();

    expect(room).toMatchObject({ current_occupancy: 2, places: 3, is_fully_occupied: false });
    expect(accommodation.total_occupied).toBe(0);
  });

  it('counts every guide in the room as one more place taken', async () => {
    rows.pilgrimAssignmentRoomIds = ['room-1', 'room-1'];
    rows.guideAssignmentRoomIds = ['room-1'];

    const { accommodation, room } = await occupancyOfFirstRoom();

    expect(room).toMatchObject({ current_occupancy: 3, is_fully_occupied: true });
    expect(accommodation.total_occupied).toBe(1);
  });

  it('shows a room that holds only a guide as taken', async () => {
    rows.rooms = [{ id: 'room-9', room_number: '901', room_type: DOUBLE }];
    rows.guideAssignmentRoomIds = ['room-9', 'room-9'];

    const { room } = await occupancyOfFirstRoom();

    expect(room).toMatchObject({ current_occupancy: 2, places: 2, is_fully_occupied: true });
  });

  it('counts an Organisator (app) in the room as a place taken (#869)', async () => {
    rows.pilgrimAssignmentRoomIds = ['room-1', 'room-1'];
    rows.organizerAssignmentRoomIds = ['room-1'];

    const { room } = await occupancyOfFirstRoom();

    expect(room.current_occupancy).toBe(room.places);
    expect(room.is_fully_occupied).toBe(true);
  });

  it('reads the guide assignments of the same rooms as the pilgrim assignments', async () => {
    await occupancyOfFirstRoom();

    const roomScopedReads = inMock.mock.calls.filter(
      ([column]) => column === 'room_availability_id',
    );
    expect(roomScopedReads).toHaveLength(PLACEMENT_TABLES);
    expect(roomScopedReads.every(([, ids]) => ids.join() === 'room-1')).toBe(true);
  });
});
