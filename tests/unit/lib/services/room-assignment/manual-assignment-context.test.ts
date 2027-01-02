import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ContextSources } from '@/lib/services/room-assignment/manual-assignment-context';

const TRIP_ID = 'trip-1';
const ROOM_ID = 'room-1';
const TRIPLE = '3-persoons';
const TRIPLE_PLACES = 3;

interface Rows {
  occupantIds: string[];
  bookedRoomTypes: Array<string | null>;
  guideAssignmentIds: string[];
  organizerAssignmentIds: string[];
}

const rows: Rows = {
  occupantIds: [],
  bookedRoomTypes: [],
  guideAssignmentIds: [],
  organizerAssignmentIds: [],
};

function makeRoomAssignmentsTable() {
  return {
    select: () => ({
      eq: () => Promise.resolve({ data: rows.occupantIds.map((pilgrim_id) => ({ pilgrim_id })) }),
    }),
  };
}

function makeTripPilgrimsTable() {
  return {
    select: () => ({
      eq: () => ({
        in: () =>
          Promise.resolve({
            data: rows.bookedRoomTypes.map((room_type_booked) => ({ room_type_booked })),
          }),
      }),
    }),
  };
}

const guideSelectEq = vi.fn();

function makeRoomGuideAssignmentsTable() {
  return {
    select: () => ({
      eq: (column: string, value: string) => {
        guideSelectEq(column, value);
        return Promise.resolve({ data: rows.guideAssignmentIds.map((id) => ({ id })) });
      },
    }),
  };
}

function makeRoomOrganizerAssignmentsTable() {
  return {
    select: () => ({
      eq: () => Promise.resolve({ data: rows.organizerAssignmentIds.map((id) => ({ id })) }),
    }),
  };
}

const TABLES: Record<string, () => unknown> = {
  room_organizer_assignments: makeRoomOrganizerAssignmentsTable,
  room_assignments: makeRoomAssignmentsTable,
  trip_pilgrims: makeTripPilgrimsTable,
  room_guide_assignments: makeRoomGuideAssignmentsTable,
};

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: (table: string) => TABLES[table]() }),
}));

vi.mock('@/lib/services/room-assignment/room-type-counts-fetch-service', () => ({
  getRoomTypePlacesForAccommodation: () => Promise.resolve({ [TRIPLE]: TRIPLE_PLACES }),
}));

const { buildManualAssignmentContext, countBedUsersInRoom } =
  await import('@/lib/services/room-assignment/manual-assignment-context');
const { evaluateManualAssignment } =
  await import('@/lib/services/room-assignment/manual-assignment-rules');

function setRoom(next: Partial<Rows>): void {
  const empty = { occupantIds: [], bookedRoomTypes: [], guideAssignmentIds: [] };
  Object.assign(rows, empty, { organizerAssignmentIds: [] }, next);
}

beforeEach(() => {
  setRoom({});
  guideSelectEq.mockClear();
});

describe('countBedUsersInRoom', () => {
  it('counts only the bed-taking pilgrims when no guide is in the room', async () => {
    setRoom({ occupantIds: ['p1', 'p2', 'baby'], bookedRoomTypes: [TRIPLE, TRIPLE, null] });

    expect(await countBedUsersInRoom(TRIP_ID, ROOM_ID)).toBe(2);
  });

  it('counts every guide in the room as one more bed', async () => {
    setRoom({
      occupantIds: ['p1', 'p2'],
      bookedRoomTypes: [TRIPLE, TRIPLE],
      guideAssignmentIds: ['g1'],
    });

    expect(await countBedUsersInRoom(TRIP_ID, ROOM_ID)).toBe(TRIPLE_PLACES);
    expect(guideSelectEq).toHaveBeenCalledWith('room_availability_id', ROOM_ID);
  });

  it('counts a room that holds only guides', async () => {
    setRoom({ guideAssignmentIds: ['g1', 'g2'] });

    expect(await countBedUsersInRoom(TRIP_ID, ROOM_ID)).toBe(2);
  });

  it('does not count a bedless pilgrim next to a guide', async () => {
    setRoom({ occupantIds: ['baby'], bookedRoomTypes: [null], guideAssignmentIds: ['g1'] });

    expect(await countBedUsersInRoom(TRIP_ID, ROOM_ID)).toBe(1);
  });

  it('counts every Organisator (app) in the room as one more bed (#869)', async () => {
    setRoom({
      occupantIds: ['p1'],
      bookedRoomTypes: [TRIPLE],
      guideAssignmentIds: ['g1'],
      organizerAssignmentIds: ['o1'],
    });

    expect(await countBedUsersInRoom(TRIP_ID, ROOM_ID)).toBe(TRIPLE_PLACES);
  });

  it('is zero for an empty room', async () => {
    expect(await countBedUsersInRoom(TRIP_ID, ROOM_ID)).toBe(0);
  });
});

describe('the pre-check of a manual placement next to a guide', () => {
  const SOURCES: ContextSources = {
    trip: { status: 'planned', end_date: '2099-12-31' },
    tripId: TRIP_ID,
    room: { id: ROOM_ID, room_type: TRIPLE, gender_type: null, accommodation_id: 'acc-1' },
    tripPilgrim: { id: 'tp-4', room_type_booked: TRIPLE, gender: 'male' },
  };

  it('refuses the 4th person in a triple with 1 guide and 2 pilgrims', async () => {
    setRoom({
      occupantIds: ['p1', 'p2'],
      bookedRoomTypes: [TRIPLE, TRIPLE],
      guideAssignmentIds: ['g1'],
    });

    const refusal = evaluateManualAssignment(await buildManualAssignmentContext(SOURCES));

    expect(refusal).toEqual({ code: 'ROOM_FULL', error: 'Deze kamer is vol.' });
  });

  it('accepts the 3rd person in a triple with 2 pilgrims and no guide', async () => {
    setRoom({ occupantIds: ['p1', 'p2'], bookedRoomTypes: [TRIPLE, TRIPLE] });

    const refusal = evaluateManualAssignment(await buildManualAssignmentContext(SOURCES));

    expect(refusal).toBeNull();
  });
});
