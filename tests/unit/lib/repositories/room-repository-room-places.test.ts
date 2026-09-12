import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Card #240 P5 follow-up: capacity lives ONLY in room_type_counts.places.
// Generated room_availability rows carry no capacity field at all — the
// bulk_upsert_room_type_counts RPC payload is the sole place `places` is
// written, never derived from the digits in a room type name.

const ACCOMMODATION_ID = '00000000-0000-0000-0000-0000000000a1';
const TRIP_ID = '00000000-0000-0000-0000-0000000000b1';
const FAMILY_ROOM = 'Familiekamer';
const FAMILY_ROOM_PLACES = 5;

interface InsertedRoom {
  accommodation_id: string;
  room_number: string;
  room_type: string;
  is_available: boolean;
}

const insertedRooms: InsertedRoom[] = [];
const rpcCalls: Array<{ name: string; params: Record<string, unknown> }> = [];

function makeSingleRowBuilder(row: Record<string, unknown>) {
  return {
    select: () => ({
      eq: () => ({ single: () => Promise.resolve({ data: row, error: null }) }),
    }),
  };
}

function makeRoomAvailabilityBuilder() {
  return {
    insert: (rows: InsertedRoom[]) => {
      insertedRooms.push(...rows);
      return { select: () => Promise.resolve({ data: rows, error: null }) };
    },
  };
}

const supabaseFake = {
  from: (table: string) => {
    if (table === 'trip_accommodations') {
      return makeSingleRowBuilder({ trip_id: TRIP_ID });
    }
    if (table === 'trips') {
      return makeSingleRowBuilder({ status: 'planned' });
    }
    if (table === 'room_availability') {
      return makeRoomAvailabilityBuilder();
    }
    throw new Error(`Unexpected table in test: ${table}`);
  },
  rpc: (name: string, params: Record<string, unknown>) => {
    rpcCalls.push({ name, params });
    return Promise.resolve({ data: null, error: null });
  },
};

vi.mock('@/lib/supabase/client', () => ({ supabase: supabaseFake }));

const { roomTypeCountsService } = await import('@/lib/repositories/room-repository');

function jsonResponse(payload: unknown): Promise<Response> {
  return Promise.resolve({ ok: true, json: () => Promise.resolve(payload) } as Response);
}

function stubEmptyAccommodation(): void {
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/room-type-counts') || url.includes('/room-availability')) {
        return jsonResponse([]);
      }
      throw new Error(`Unexpected fetch in test: ${url}`);
    }),
  );
}

function roomsOfType(roomType: string): InsertedRoom[] {
  return insertedRooms.filter((room) => room.room_type === roomType);
}

const EXPECTED_ROOM_FIELDS = [
  'accommodation_id',
  'room_number',
  'room_type',
  'is_available',
].sort();

/** Asserts a generated room carries exactly these fields — no capacity field of any name. */
function expectNoCapacityField(room: InsertedRoom): void {
  expect(Object.keys(room).sort()).toEqual(EXPECTED_ROOM_FIELDS);
}

function upsertCountParams(): Array<Record<string, unknown>> {
  const call = rpcCalls.find((entry) => entry.name === 'bulk_upsert_room_type_counts');
  return (call?.params._param_counts ?? []) as Array<Record<string, unknown>>;
}

beforeEach(() => {
  insertedRooms.length = 0;
  rpcCalls.length = 0;
  stubEmptyAccommodation();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('roomTypeCountsService.upsert — capacity lives only in room_type_counts', () => {
  it('creates rooms for a nameless-capacity room type with no capacity field', async () => {
    await roomTypeCountsService.upsert(ACCOMMODATION_ID, [
      { room_type: FAMILY_ROOM, count: 2, places: FAMILY_ROOM_PLACES },
    ]);

    const rooms = roomsOfType(FAMILY_ROOM);
    expect(rooms).toHaveLength(2);
    rooms.forEach(expectNoCapacityField);
  });

  it('never writes a capacity field derived from the room type name', async () => {
    await roomTypeCountsService.upsert(ACCOMMODATION_ID, [
      { room_type: '3-persoons', count: 1, places: FAMILY_ROOM_PLACES },
    ]);

    expectNoCapacityField(roomsOfType('3-persoons')[0]);
  });

  it('keeps room_number sequencing for a legacy 2-persoons room type', async () => {
    await roomTypeCountsService.upsert(ACCOMMODATION_ID, [
      { room_type: '2-persoons', count: 3, places: 2 },
    ]);

    const rooms = roomsOfType('2-persoons');
    expect(rooms.map((room) => room.room_number)).toEqual(['001', '002', '003']);
    rooms.forEach(expectNoCapacityField);
  });

  it('passes the places of every room type to the bulk upsert', async () => {
    await roomTypeCountsService.upsert(ACCOMMODATION_ID, [
      { room_type: '2-persoons', count: 1, places: 2 },
      { room_type: FAMILY_ROOM, count: 1, places: FAMILY_ROOM_PLACES },
    ]);

    expect(upsertCountParams()).toEqual([
      { room_type: '2-persoons', count: 1, places: 2, remarks: '' },
      { room_type: FAMILY_ROOM, count: 1, places: FAMILY_ROOM_PLACES, remarks: '' },
    ]);
  });
});
