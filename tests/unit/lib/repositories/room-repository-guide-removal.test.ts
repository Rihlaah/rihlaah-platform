import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Card #680: lowering a room-type count removes the last rooms of that type. A room that holds a
// guide is warned about like a room that holds pilgrims, because the database cascade drops the
// guide's placement together with the room.

const ACCOMMODATION_ID = '00000000-0000-0000-0000-0000000000a1';
const TRIP_ID = '00000000-0000-0000-0000-0000000000b1';
const DOUBLE_ROOM = '2-persoons';
const DOUBLE_PLACES = 2;

interface FakeRoom {
  id: string;
  accommodation_id: string;
  room_number: string;
  room_type: string;
  places: number;
  is_available: boolean;
  assignments: Array<{ id: string; pilgrim_id: string }>;
  guide_assignments: Array<{
    id: string;
    guide_id: string;
    guide: { id: string; first_name: string; last_name: string; gender: null };
  }>;
}

const deletedRoomIds: string[] = [];
let rooms: FakeRoom[] = [];

function room(id: string, overrides: Partial<FakeRoom> = {}): FakeRoom {
  return {
    id,
    accommodation_id: ACCOMMODATION_ID,
    room_number: id.toUpperCase(),
    room_type: DOUBLE_ROOM,
    places: DOUBLE_PLACES,
    is_available: true,
    assignments: [],
    guide_assignments: [],
    ...overrides,
  };
}

function guideRow(guideId: string, firstName: string, lastName: string) {
  return {
    id: `rga-${guideId}`,
    guide_id: guideId,
    guide: { id: guideId, first_name: firstName, last_name: lastName, gender: null },
  };
}

function singleRowBuilder(row: Record<string, unknown>) {
  return {
    select: () => ({
      eq: () => ({ single: () => Promise.resolve({ data: row, error: null }) }),
    }),
  };
}

const supabaseFake = {
  from: (table: string) => {
    if (table === 'trip_accommodations') {
      return singleRowBuilder({ trip_id: TRIP_ID });
    }
    if (table === 'trips') {
      return singleRowBuilder({ status: 'planned' });
    }
    if (table === 'room_availability') {
      return {
        delete: () => ({
          in: (_column: string, ids: string[]) => {
            deletedRoomIds.push(...ids);
            return Promise.resolve({ error: null });
          },
        }),
      };
    }
    throw new Error(`Unexpected table in test: ${table}`);
  },
  rpc: () => Promise.resolve({ data: null, error: null }),
};

vi.mock('@/lib/supabase/client', () => ({ supabase: supabaseFake }));

const { roomTypeCountsService } = await import('@/lib/repositories/room-repository');

function jsonResponse(payload: unknown): Promise<Response> {
  return Promise.resolve({ ok: true, json: () => Promise.resolve(payload) } as Response);
}

function stubAccommodation(): void {
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/room-type-counts')) {
        return jsonResponse([
          { room_type: DOUBLE_ROOM, count: rooms.length, places: DOUBLE_PLACES },
        ]);
      }
      if (url.includes('/room-availability')) {
        return jsonResponse(rooms);
      }
      throw new Error(`Unexpected fetch in test: ${url}`);
    }),
  );
}

function lowerDoubleRoomsTo(count: number) {
  return roomTypeCountsService.upsert(ACCOMMODATION_ID, [
    { room_type: DOUBLE_ROOM, count, places: DOUBLE_PLACES },
  ]);
}

beforeEach(() => {
  deletedRoomIds.length = 0;
  rooms = [];
  stubAccommodation();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('roomTypeCountsService.upsert: removing a room that holds a guide (card #680)', () => {
  it('asks for confirmation when the room to remove holds only a guide, and deletes nothing', async () => {
    rooms = [room('r1'), room('r2', { guide_assignments: [guideRow('g1', 'Amina', 'Bakker')] })];

    const result = await lowerDoubleRoomsTo(1);

    expect(result).toMatchObject({
      needsConfirmation: true,
      totalAffectedPilgrims: 0,
    });
    expect((result as { affectedRooms: FakeRoom[] }).affectedRooms.map((r) => r.id)).toEqual([
      'r2',
    ]);
    expect(deletedRoomIds).toEqual([]);
  });

  it('hands the guide names to the confirmation through the affected room', async () => {
    rooms = [room('r1'), room('r2', { guide_assignments: [guideRow('g1', 'Amina', 'Bakker')] })];

    const result = (await lowerDoubleRoomsTo(1)) as { affectedRooms: FakeRoom[] };

    expect(result.affectedRooms[0].guide_assignments[0].guide.first_name).toBe('Amina');
  });

  it('counts the pilgrims of a room that holds a pilgrim and a guide, as before', async () => {
    rooms = [
      room('r1'),
      room('r2', {
        assignments: [{ id: 'a1', pilgrim_id: 'p1' }],
        guide_assignments: [guideRow('g1', 'Amina', 'Bakker')],
      }),
    ];

    const result = await lowerDoubleRoomsTo(1);

    expect(result).toMatchObject({ needsConfirmation: true, totalAffectedPilgrims: 1 });
  });

  it('still asks for confirmation for a room that holds only a pilgrim', async () => {
    rooms = [room('r1'), room('r2', { assignments: [{ id: 'a1', pilgrim_id: 'p1' }] })];

    const result = await lowerDoubleRoomsTo(1);

    expect(result).toMatchObject({ needsConfirmation: true, totalAffectedPilgrims: 1 });
  });

  it('removes an empty room without confirmation, exactly as before', async () => {
    rooms = [room('r1'), room('r2')];

    const result = await lowerDoubleRoomsTo(1);

    expect(result).not.toHaveProperty('needsConfirmation');
    expect(deletedRoomIds).toEqual(['r2']);
  });
});
