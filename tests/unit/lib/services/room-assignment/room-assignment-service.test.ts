import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ACCOMMODATION_ID = 'accom-1';
const TRIP_ID = 'trip-1';

const roomAvailabilityRows = [
  {
    id: 'room-1',
    room_number: '101',
    room_type: '2-persoons',
    gender_type: null,
    accommodation_id: ACCOMMODATION_ID,
  },
];

const roomTypeCountRows = [{ room_type: '2-persoons', places: 2 }];

const tripPilgrimRows = [
  {
    pilgrim_id: 'p1',
    booking_number: 'BK001',
    room_type_booked: '2-persoons',
    co_bookers_together: true,
    pilgrims: { id: 'p1', first_name: 'Fatima', last_name: 'Ali', gender: 'female' },
  },
  {
    pilgrim_id: 'p2',
    booking_number: 'BK001',
    room_type_booked: '2-persoons',
    co_bookers_together: true,
    pilgrims: { id: 'p2', first_name: 'Sara', last_name: 'Ali', gender: 'female' },
  },
];

const deleteInMock = vi.fn();
const insertAssignmentsMock = vi.fn();
const updateGenderTypeMock = vi.fn();

function makeRoomAvailabilityBuilder() {
  return {
    select: () => ({
      eq: () => Promise.resolve({ data: roomAvailabilityRows, error: null }),
    }),
    update: (patch: Record<string, unknown>) => ({
      eq: (column: string, value: string) => {
        updateGenderTypeMock(patch, value);
        return Promise.resolve({ data: null, error: null });
      },
    }),
  };
}

function makeRoomAssignmentsBuilder() {
  return {
    delete: () => ({
      in: (column: string, ids: string[]) => {
        deleteInMock(ids);
        return Promise.resolve({ data: null, error: null });
      },
    }),
    insert: (rows: unknown) => {
      insertAssignmentsMock(rows);
      return Promise.resolve({ data: null, error: null });
    },
  };
}

const roomTypeCountsSelectMock = vi.fn();

function makeRoomTypeCountsBuilder() {
  return {
    select: (columns: string) => {
      roomTypeCountsSelectMock(columns);
      return {
        eq: () => Promise.resolve({ data: roomTypeCountRows, error: null }),
      };
    },
  };
}

function makeTripPilgrimsBuilder() {
  return {
    select: () => ({
      eq: () => Promise.resolve({ data: tripPilgrimRows, error: null }),
    }),
  };
}

// Card #680: no guide is placed in any room, so no room is frozen and the run is unchanged.
function makeRoomGuideAssignmentsBuilder() {
  return {
    select: () => ({
      eq: () => Promise.resolve({ data: [], error: null }),
    }),
  };
}

const fromMock = vi.fn((table: string) => {
  if (table === 'room_availability') {
    return makeRoomAvailabilityBuilder();
  }
  if (table === 'room_assignments') {
    return makeRoomAssignmentsBuilder();
  }
  if (table === 'room_guide_assignments') {
    return makeRoomGuideAssignmentsBuilder();
  }
  if (table === 'trip_pilgrims') {
    return makeTripPilgrimsBuilder();
  }
  if (table === 'room_type_counts') {
    return makeRoomTypeCountsBuilder();
  }
  // Card #865: nobody chose a room.
  if (table === 'booking_pilgrims') {
    return { select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }) };
  }
  // Card #803: no hotel of the trip is an upgrade hotel, so nothing is filtered.
  if (table === 'trip_accommodations') {
    return { select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }) };
  }
  throw new Error(`Unexpected table in test: ${table}`);
});

const rpcMock = vi.fn((_name: string, _args: unknown) => Promise.resolve({ error: null }));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: fromMock, rpc: rpcMock }),
}));

const { performAutomaticRoomAssignment } =
  await import('@/lib/services/room-assignment/room-assignment-service');

beforeEach(() => {
  deleteInMock.mockClear();
  insertAssignmentsMock.mockClear();
  updateGenderTypeMock.mockClear();
  roomTypeCountsSelectMock.mockClear();
  fromMock.mockClear();
  rpcMock.mockClear();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('performAutomaticRoomAssignment', () => {
  it('clears nothing when the plan cannot be made', async () => {
    fromMock.mockImplementationOnce(() => {
      throw new Error('connection lost');
    });

    await expect(
      performAutomaticRoomAssignment(ACCOMMODATION_ID, TRIP_ID, 'user-1'),
    ).rejects.toThrow('connection lost');

    expect(deleteInMock).not.toHaveBeenCalled();
    expect(insertAssignmentsMock).not.toHaveBeenCalled();
  });

  it('reads everything before it clears the hotel', async () => {
    await performAutomaticRoomAssignment(ACCOMMODATION_ID, TRIP_ID, 'user-1');

    const readTables = ['room_availability', 'trip_pilgrims', 'booking_pilgrims'];
    const firstReads = readTables.map(
      (table) =>
        fromMock.mock.invocationCallOrder[
          fromMock.mock.calls.findIndex(([called]) => called === table)
        ],
    );
    const clearOrder = deleteInMock.mock.invocationCallOrder[0];
    expect(firstReads.every((order) => order < clearOrder)).toBe(true);
  });

  it('TC-ROOM-06: wipes existing assignments for the accommodation before reassigning', async () => {
    await performAutomaticRoomAssignment(ACCOMMODATION_ID, TRIP_ID, 'user-1');

    expect(deleteInMock).toHaveBeenCalledWith(['room-1']);
    const wipeOrder = deleteInMock.mock.invocationCallOrder[0];
    const insertOrder = insertAssignmentsMock.mock.invocationCallOrder[0];
    expect(wipeOrder).toBeLessThan(insertOrder);
  });

  it('TC-ROOM-06: persists the newly computed assignments without duplicates', async () => {
    const outcome = await performAutomaticRoomAssignment(ACCOMMODATION_ID, TRIP_ID, 'user-1');

    expect(insertAssignmentsMock).toHaveBeenCalledTimes(1);
    const inserted = insertAssignmentsMock.mock.calls[0][0] as Array<{ pilgrim_id: string }>;
    const pilgrimIds = inserted.map((row) => row.pilgrim_id);
    expect(new Set(pilgrimIds).size).toBe(pilgrimIds.length);
    expect(outcome.success).toBe(true);
    expect(outcome.assignedPilgrims).toBe(2);
  });

  it('TC-ROOM-06: updates the room gender_type after reassignment', async () => {
    await performAutomaticRoomAssignment(ACCOMMODATION_ID, TRIP_ID, 'user-1');

    expect(updateGenderTypeMock).toHaveBeenCalledWith({ gender_type: 'Female' }, 'room-1');
  });

  it('stores the given assigned_by on every assignment', async () => {
    await performAutomaticRoomAssignment(ACCOMMODATION_ID, TRIP_ID, 'user-1');

    const inserted = insertAssignmentsMock.mock.calls[0][0] as Array<{ assigned_by: unknown }>;
    expect(inserted.every((row) => row.assigned_by === 'user-1')).toBe(true);
  });

  // Card #281: an admin acting through an org grant is never stored as actor.
  it('stores a null assigned_by when no actor may be recorded', async () => {
    await performAutomaticRoomAssignment(ACCOMMODATION_ID, TRIP_ID, null);

    const inserted = insertAssignmentsMock.mock.calls[0][0] as Array<{ assigned_by: unknown }>;
    expect(inserted.length).toBeGreaterThan(0);
    expect(inserted.every((row) => row.assigned_by === null)).toBe(true);
  });

  it('reads the stored places per room type instead of parsing room type names', async () => {
    await performAutomaticRoomAssignment(ACCOMMODATION_ID, TRIP_ID, 'user-1');

    expect(roomTypeCountsSelectMock).toHaveBeenCalledWith('room_type, places');
  });

  it('replaces the stored unplaced reasons of the accommodation after the run', async () => {
    await performAutomaticRoomAssignment(ACCOMMODATION_ID, TRIP_ID, 'user-1');

    expect(rpcMock).toHaveBeenCalledWith('rpc_replace_unassigned_pilgrim_reasons', {
      p_accommodation_id: ACCOMMODATION_ID,
      p_reasons: [],
    });
    const insertOrder = insertAssignmentsMock.mock.invocationCallOrder[0];
    expect(rpcMock.mock.invocationCallOrder[0]).toBeGreaterThan(insertOrder);
  });
});
