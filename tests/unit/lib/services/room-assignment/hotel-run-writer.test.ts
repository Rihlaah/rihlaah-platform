import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { HotelRunPlan } from '@/lib/services/room-assignment/hotel-run-planner';

/** Card #866: a hotel whose write fails keeps its old assignment, whichever write it was. */

interface Row {
  id: string;
  pilgrim_id: string;
  room_availability_id: string;
  assigned_by: string | null;
  assigned_at: string;
}

const stored = { rows: [] as Row[], genders: {} as Record<string, unknown> };
/** The step that fails: 'delete', 'insert', 'gender', 'reasons', 'placed' or 'upsert'. */
const failing = new Set<string>();
/** What another organizer saves while this run inserts its rows. */
const meanwhile: Row[] = [];
/** The rooms of the hotel that is run; every other room id is in another hotel. */
const HOTEL_ROOMS = ['r1', 'r2'];

const answer = (step: string, data: unknown = null) =>
  Promise.resolve(
    failing.has(step) ? { data: null, error: { message: step } } : { data, error: null },
  );

/** A delete that removes the matching rows when it is awaited. */
function deletion(matches: Array<(row: Row) => boolean>): unknown {
  const narrow = (match: (row: Row) => boolean) => deletion([...matches, match]);
  return {
    in: (_column: string, ids: string[]) => narrow((row) => ids.includes(row.room_availability_id)),
    eq: (_column: string, time: string) => narrow((row) => row.assigned_at === time),
    not: (_column: string, _operator: string, list: string) =>
      narrow((row) => !list.slice(1, -1).split(',').includes(row.pilgrim_id)),
    then: (resolve: (value: unknown) => unknown) => {
      if (!failing.has('delete')) {
        stored.rows = stored.rows.filter((row) => !matches.every((match) => match(row)));
      }
      return answer('delete').then(resolve);
    },
  };
}

const roomAssignments = {
  select: () => ({
    // Who has a room in this hotel now.
    eq: () =>
      answer(
        'placed',
        stored.rows.filter((row) => HOTEL_ROOMS.includes(row.room_availability_id)),
      ),
    in: (_column: string, ids: string[]) =>
      answer(
        'read',
        stored.rows.filter((row) => ids.includes(row.room_availability_id)),
      ),
  }),
  delete: () => deletion([]),
  insert: (rows: Row[]) => {
    stored.rows.push(...meanwhile.splice(0));
    if (!failing.has('insert')) {
      stored.rows.push(...rows.map((row) => ({ ...row, id: `new-${row.pilgrim_id}` })));
    }
    return answer('insert');
  },
  upsert: (rows: Row[]) => {
    if (rows.some((row) => failing.has(`upsert:${row.id}`))) {
      return Promise.resolve({ data: null, error: { message: 'refused' } });
    }
    if (!failing.has('upsert')) {
      const known = new Set(stored.rows.map((row) => row.id));
      stored.rows.push(...rows.filter((row) => !known.has(row.id)));
    }
    return answer('upsert');
  },
};

const roomAvailability = {
  update: ({ gender_type }: { gender_type: unknown }) => ({
    eq: (_column: string, roomId: string) => {
      // Only the new value of r2 fails, so r1 already has its new gender by then.
      if (failing.has('gender') && roomId === 'r2' && gender_type === 'Female') {
        return answer('gender');
      }
      stored.genders[roomId] = gender_type;
      return Promise.resolve({ data: null, error: null });
    },
  }),
};

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => (table === 'room_assignments' ? roomAssignments : roomAvailability),
    rpc: () => answer('reasons'),
  }),
}));

const { applyHotelRunPlan } = await import('@/lib/services/room-assignment/hotel-run-writer');
const { HotelNotRestoredError } = await import('@/lib/services/room-assignment/hotel-run-restore');

const OLD_ROWS: Row[] = [
  ['a1', 'ahmed', 'r2'],
  ['a2', 'fatima', 'r1'],
  ['a3', 'kept', 'r1'],
].map(([id, pilgrim_id, room_availability_id]) => ({
  id,
  pilgrim_id,
  room_availability_id,
  assigned_by: 'user-0',
  assigned_at: '2026-01-01T00:00:00+00:00',
}));
const OLD_GENDERS = { r1: 'Mixed', r2: null };

const PLAN: HotelRunPlan = {
  accommodationId: 'hotel',
  tripId: 'trip-1',
  hasPilgrims: true,
  hasUpgradeStay: false,
  roomsToAdd: [],
  clearance: { roomIds: ['r1', 'r2'], keptPilgrimIds: ['kept'] },
  assignments: [
    { pilgrim_id: 'ahmed', room_availability_id: 'r1' },
    { pilgrim_id: 'fatima', room_availability_id: 'r2' },
  ],
  roomGenderUpdates: [
    { room_availability_id: 'r1', gender_type: 'Male' },
    { room_availability_id: 'r2', gender_type: 'Female' },
  ],
  currentRoomGenders: [
    { room_availability_id: 'r1', gender_type: 'Mixed' },
    { room_availability_id: 'r2', gender_type: null },
  ],
  unassigned: [],
  offeredRoomIds: ['r1', 'r2'],
};
const PARTIAL_PLAN: HotelRunPlan = {
  ...PLAN,
  clearance: null,
  assignments: [{ pilgrim_id: 'new', room_availability_id: 'r2' }],
};

const byId = (rows: Row[]) => [...rows].sort((left, right) => left.id.localeCompare(right.id));

beforeEach(() => {
  stored.rows = OLD_ROWS.map((row) => ({ ...row }));
  stored.genders = { ...OLD_GENDERS };
  failing.clear();
  meanwhile.length = 0;
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('applyHotelRunPlan', () => {
  it('replaces the assignment and says how many pilgrims got a room', async () => {
    expect(await applyHotelRunPlan(PLAN, 'user-1')).toBe(2);

    const rooms = stored.rows.map((row) => [row.pilgrim_id, row.room_availability_id]);
    expect(Object.fromEntries(rooms)).toEqual({ ahmed: 'r1', fatima: 'r2', kept: 'r1' });
    expect(stored.genders).toEqual({ r1: 'Male', r2: 'Female' });
  });

  it.each(['delete', 'insert', 'gender', 'reasons'])(
    'puts the old rows and genders back when the %s fails',
    async (step) => {
      failing.add(step);
      const run = applyHotelRunPlan(PLAN, 'user-1');

      await expect(run).rejects.toThrow(step);
      expect(byId(stored.rows)).toEqual(OLD_ROWS);
      expect(stored.genders).toEqual(OLD_GENDERS);
    },
  );

  it.each(['insert', 'gender', 'reasons'])(
    'leaves nothing of a partial run behind when the %s fails',
    async (step) => {
      failing.add(step);

      await expect(applyHotelRunPlan(PARTIAL_PLAN, 'user-1')).rejects.toThrow(step);

      expect(byId(stored.rows)).toEqual(OLD_ROWS);
      expect(stored.genders).toEqual(OLD_GENDERS);
    },
  );

  it('says so when the old assignment cannot be put back', async () => {
    failing.add('insert').add('upsert');

    await expect(applyHotelRunPlan(PLAN, 'user-1')).rejects.toBeInstanceOf(HotelNotRestoredError);
  });

  it('puts everybody else back when the database refuses one old row', async () => {
    failing.add('insert').add('upsert:a1');

    await expect(applyHotelRunPlan(PLAN, 'user-1')).rejects.toBeInstanceOf(HotelNotRestoredError);

    expect(byId(stored.rows).map((row) => row.id)).toEqual(['a2', 'a3']);
  });
});

/** Another organizer gives this pilgrim a room after the run was planned. */
function placedMeanwhile(pilgrimId: string, roomId: string): Row {
  const row = {
    id: `other-${pilgrimId}`,
    pilgrim_id: pilgrimId,
    room_availability_id: roomId,
    assigned_by: 'user-2',
    assigned_at: '2026-02-02T00:00:00+00:00',
  };
  stored.rows.push(row);
  return row;
}

const rowsOf = (pilgrimId: string) =>
  stored.rows.filter((row) => row.pilgrim_id === pilgrimId).map((row) => row.room_availability_id);

const TWO_NEW: HotelRunPlan = {
  ...PARTIAL_PLAN,
  assignments: [
    { pilgrim_id: 'new', room_availability_id: 'r2' },
    { pilgrim_id: 'other', room_availability_id: 'r1' },
  ],
};

describe('a pilgrim who has a room by now', () => {
  it('gets no second room in this hotel and is not counted', async () => {
    placedMeanwhile('new', 'r1');

    expect(await applyHotelRunPlan(TWO_NEW, 'user-1')).toBe(1);

    expect(rowsOf('new')).toEqual(['r1']);
    expect(rowsOf('other')).toEqual(['r1']);
  });

  it('is still placed when that room is in another hotel', async () => {
    placedMeanwhile('new', 'elsewhere');

    expect(await applyHotelRunPlan(TWO_NEW, 'user-1')).toBe(2);

    expect(rowsOf('new')).toEqual(['elsewhere', 'r2']);
  });

  it('leaves the gender of a room that gains nobody in a partial run', async () => {
    placedMeanwhile('new', 'r1');

    await applyHotelRunPlan(TWO_NEW, 'user-1');

    expect(stored.genders).toEqual({ r1: 'Male', r2: null });
  });

  it('writes every planned gender when nobody is dropped', async () => {
    await applyHotelRunPlan(PARTIAL_PLAN, 'user-1');

    expect(stored.genders).toEqual({ r1: 'Male', r2: 'Female' });
  });

  it('writes every planned gender in a rebuild, also when somebody is dropped', async () => {
    const plan = { ...PLAN, clearance: { roomIds: ['r2'], keptPilgrimIds: [] } };

    expect(await applyHotelRunPlan(plan, 'user-1')).toBe(1);

    expect(stored.genders).toEqual({ r1: 'Male', r2: 'Female' });
  });

  it('keeps the old assignment when that read fails', async () => {
    failing.add('placed');

    await expect(applyHotelRunPlan(PLAN, 'user-1')).rejects.toThrow('placed');

    expect(byId(stored.rows)).toEqual(OLD_ROWS);
  });
});

describe('the undo of a rebuild', () => {
  const otherRunsRow: Row = {
    id: 'other-ahmed',
    pilgrim_id: 'ahmed',
    room_availability_id: 'r1',
    assigned_by: 'user-2',
    assigned_at: '2026-02-02T00:00:00+00:00',
  };

  it('puts no old row back for a pilgrim who has a room here by now', async () => {
    meanwhile.push(otherRunsRow);
    failing.add('insert');

    await expect(applyHotelRunPlan(PLAN, 'user-1')).rejects.toThrow('insert');

    expect(byId(stored.rows).map((row) => row.id)).toEqual(['a2', 'a3', 'other-ahmed']);
  });
});
