import { beforeEach, describe, expect, it, vi } from 'vitest';

const ACCOMMODATION_ID = 'acc-1';
const TRIP_ID = 'trip-1';
const ROOM_ID = 'room-1';
const ASSIGNMENT_ID = 'roa-1';

interface Fixture {
  placement: { room_availability_id: string } | null;
  trip: { status: string; end_date: string };
}

const fixture: Fixture = {
  placement: { room_availability_id: ROOM_ID },
  trip: { status: 'planned', end_date: '2099-12-31' },
};

const deleteEq = vi.fn();
const selectedTables: string[] = [];

function makeAssignmentsTable() {
  return {
    select: () => ({
      eq: () => ({
        maybeSingle: () => Promise.resolve({ data: fixture.placement, error: null }),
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
    if (table === 'room_organizer_assignments') {
      return makeAssignmentsTable();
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

const assignOrganizerToRoomAction = vi.fn();
vi.mock('@/lib/actions/room-assignment', () => ({
  assignOrganizerToRoomAction: (...args: unknown[]) => assignOrganizerToRoomAction(...args),
}));

const { roomOrganizerAssignmentService } =
  await import('@/lib/repositories/room-organizer-repository');
const { RoomAssignmentRefusedError } = await import('@/lib/repositories/room-repository');

const INPUT = { room_availability_id: ROOM_ID, user_id: 'user-1', move: true };

beforeEach(() => {
  vi.clearAllMocks();
  selectedTables.length = 0;
  fixture.placement = { room_availability_id: ROOM_ID };
  fixture.trip = { status: 'planned', end_date: '2099-12-31' };
});

describe('assignOrganizer (#869)', () => {
  it('asks the server action to place or move the person', async () => {
    assignOrganizerToRoomAction.mockResolvedValue({ ok: true });

    await roomOrganizerAssignmentService.assignOrganizer(INPUT);

    expect(assignOrganizerToRoomAction).toHaveBeenCalledWith(ROOM_ID, 'user-1', true);
  });

  it('throws the refusal of the server', async () => {
    assignOrganizerToRoomAction.mockResolvedValue({ ok: false, code: 'ROOM_FULL', error: 'Vol.' });

    await expect(roomOrganizerAssignmentService.assignOrganizer(INPUT)).rejects.toThrow(
      RoomAssignmentRefusedError,
    );
  });
});

describe('removeOrganizer (#869)', () => {
  it('deletes the placement', async () => {
    await roomOrganizerAssignmentService.removeOrganizer(ASSIGNMENT_ID);

    expect(deleteEq).toHaveBeenCalledWith('id', ASSIGNMENT_ID);
  });

  it('does nothing when the placement is gone already', async () => {
    fixture.placement = null;

    await roomOrganizerAssignmentService.removeOrganizer(ASSIGNMENT_ID);

    expect(deleteEq).not.toHaveBeenCalled();
  });

  it('refuses on an archived trip', async () => {
    fixture.trip = { status: 'archived', end_date: '2099-12-31' };

    await expect(roomOrganizerAssignmentService.removeOrganizer(ASSIGNMENT_ID)).rejects.toThrow(
      'gearchiveerd',
    );
    expect(deleteEq).not.toHaveBeenCalled();
  });
});
