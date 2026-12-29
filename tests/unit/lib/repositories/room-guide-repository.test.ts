import { beforeEach, describe, expect, it, vi } from 'vitest';

const ACCOMMODATION_ID = 'acc-1';
const TRIP_ID = 'trip-1';
const ROOM_ID = 'room-1';
const ASSIGNMENT_ID = 'rga-1';

interface Fixture {
  guideAssignment: { room_availability_id: string } | null;
  trip: { status: string; end_date: string };
}

const fixture: Fixture = {
  guideAssignment: { room_availability_id: ROOM_ID },
  trip: { status: 'planned', end_date: '2099-12-31' },
};

const deleteEq = vi.fn();
const selectedTables: string[] = [];

function makeGuideAssignmentsTable() {
  return {
    select: () => ({
      eq: () => ({
        maybeSingle: () => Promise.resolve({ data: fixture.guideAssignment, error: null }),
      }),
    }),
    delete: () => ({
      eq: (column: string, value: string) => {
        deleteEq(column, value);
        return Promise.resolve({ error: null });
      },
    }),
  };
}

function makeSingleRowTable(row: () => unknown) {
  return {
    select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: row(), error: null }) }) }),
  };
}

const supabaseFake = {
  from: (table: string) => {
    selectedTables.push(table);
    if (table === 'room_guide_assignments') {
      return makeGuideAssignmentsTable();
    }
    if (table === 'room_availability') {
      return makeSingleRowTable(() => ({ accommodation_id: ACCOMMODATION_ID }));
    }
    if (table === 'trip_accommodations') {
      return makeSingleRowTable(() => ({ trip_id: TRIP_ID }));
    }
    if (table === 'trips') {
      return makeSingleRowTable(() => fixture.trip);
    }
    throw new Error(`Unexpected table in test: ${table}`);
  },
};

vi.mock('@/lib/supabase/client', () => ({ supabase: supabaseFake }));

const assignGuideToRoomAction = vi.fn();
vi.mock('@/lib/actions/room-assignment', () => ({
  assignGuideToRoomAction: (...args: unknown[]) => assignGuideToRoomAction(...args),
}));

const { roomGuideAssignmentService } = await import('@/lib/repositories/room-guide-repository');
const { RoomAssignmentRefusedError } = await import('@/lib/repositories/room-repository');

beforeEach(() => {
  fixture.guideAssignment = { room_availability_id: ROOM_ID };
  fixture.trip = { status: 'planned', end_date: '2099-12-31' };
  deleteEq.mockReset();
  assignGuideToRoomAction.mockReset();
  selectedTables.length = 0;
});

describe('roomGuideAssignmentService.assignGuide', () => {
  it('places the guide through the server action', async () => {
    const placed = { ok: true, assignmentId: ASSIGNMENT_ID, previousRoomAvailabilityId: null };
    assignGuideToRoomAction.mockResolvedValue(placed);

    const result = await roomGuideAssignmentService.assignGuide({
      room_availability_id: ROOM_ID,
      guide_id: 'guide-1',
      move: false,
    });

    expect(assignGuideToRoomAction).toHaveBeenCalledWith(ROOM_ID, 'guide-1', false);
    expect(result).toBe(placed);
  });

  it('passes the move flag on', async () => {
    assignGuideToRoomAction.mockResolvedValue({ ok: true });

    await roomGuideAssignmentService.assignGuide({
      room_availability_id: ROOM_ID,
      guide_id: 'guide-1',
      move: true,
    });

    expect(assignGuideToRoomAction).toHaveBeenCalledWith(ROOM_ID, 'guide-1', true);
  });

  it('throws the Dutch refusal of the server', async () => {
    assignGuideToRoomAction.mockResolvedValue({
      ok: false,
      code: 'ROOM_FULL',
      error: 'Deze kamer is vol.',
    });

    const attempt = roomGuideAssignmentService.assignGuide({
      room_availability_id: ROOM_ID,
      guide_id: 'guide-1',
      move: false,
    });

    await expect(attempt).rejects.toBeInstanceOf(RoomAssignmentRefusedError);
    await expect(attempt).rejects.toMatchObject({
      code: 'ROOM_FULL',
      message: 'Deze kamer is vol.',
    });
  });
});

describe('roomGuideAssignmentService.removeGuide', () => {
  it('deletes the guide assignment of a running trip', async () => {
    await roomGuideAssignmentService.removeGuide(ASSIGNMENT_ID);

    expect(deleteEq).toHaveBeenCalledWith('id', ASSIGNMENT_ID);
  });

  it('refuses an archived trip before deleting', async () => {
    fixture.trip = { status: 'archived', end_date: '2099-12-31' };

    await expect(roomGuideAssignmentService.removeGuide(ASSIGNMENT_ID)).rejects.toMatchObject({
      code: 'TRIP_ARCHIVED',
    });
    expect(deleteEq).not.toHaveBeenCalled();
  });

  it('refuses a trip past its end date before deleting', async () => {
    fixture.trip = { status: 'planned', end_date: '2000-01-01' };

    await expect(roomGuideAssignmentService.removeGuide(ASSIGNMENT_ID)).rejects.toMatchObject({
      code: 'TRIP_ARCHIVED',
    });
    expect(deleteEq).not.toHaveBeenCalled();
  });

  it('is idempotent when the assignment is already gone', async () => {
    fixture.guideAssignment = null;

    await expect(roomGuideAssignmentService.removeGuide(ASSIGNMENT_ID)).resolves.toBeUndefined();
    expect(deleteEq).not.toHaveBeenCalled();
  });
});
