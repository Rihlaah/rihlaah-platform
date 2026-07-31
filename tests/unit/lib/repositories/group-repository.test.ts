import { beforeEach, describe, expect, it, vi } from 'vitest';

// ── Browser Supabase client fake ─────────────────────────────────────────────
// assignPilgrim() / batchAssignPilgrims() write through the browser client
// (`@/lib/supabase/client`), not the admin client. We only need to observe
// the payload handed to `.insert()` on the `group_pilgrims` table — this is
// the regression coverage for card #150 (group_pilgrims.trip_id is NOT NULL
// in the live schema, but the insert never supplied it).

const GROUP_ID = '00000000-0000-0000-0000-0000000000aa';
const TRIP_ID = '00000000-0000-0000-0000-0000000000bb';
const PILGRIM_ID = '00000000-0000-0000-0000-0000000000cc';
const OTHER_PILGRIM_ID = '00000000-0000-0000-0000-0000000000dd';

function makeInsertResult(singleData: Record<string, unknown>, listData: unknown[]) {
  const result: PromiseLike<{ data: unknown[]; error: null }> & {
    single: () => Promise<{ data: Record<string, unknown>; error: null }>;
  } = {
    single: () => Promise.resolve({ data: singleData, error: null }),
    then: (resolve, reject) =>
      Promise.resolve({ data: listData, error: null }).then(resolve, reject),
  };
  return result;
}

const insertMock = vi.fn((payload: Record<string, unknown> | Record<string, unknown>[]) => ({
  select: () =>
    makeInsertResult(
      Array.isArray(payload) ? { id: 'gp-1', ...payload[0] } : { id: 'gp-1', ...payload },
      Array.isArray(payload) ? payload.map((row, index) => ({ id: `gp-${index}`, ...row })) : [],
    ),
}));

const fromMock = vi.fn((_table: string) => ({ insert: insertMock }));

vi.mock('@/lib/supabase/client', () => ({
  supabase: { from: (table: string) => fromMock(table) },
}));

beforeEach(() => {
  insertMock.mockClear();
  fromMock.mockClear();
});

async function importRepository() {
  return import('@/lib/repositories/group-repository');
}

describe('groupService.assignPilgrim', () => {
  it('includes trip_id alongside group_id and pilgrim_id in the insert payload', async () => {
    const { groupService } = await importRepository();

    await groupService.assignPilgrim({ groupId: GROUP_ID, pilgrimId: PILGRIM_ID, tripId: TRIP_ID });

    expect(insertMock).toHaveBeenCalledWith({
      group_id: GROUP_ID,
      pilgrim_id: PILGRIM_ID,
      trip_id: TRIP_ID,
    });
  });
});

describe('groupService.batchAssignPilgrims', () => {
  it('includes trip_id on every row of the insert payload', async () => {
    const { groupService } = await importRepository();

    await groupService.batchAssignPilgrims({
      groupId: GROUP_ID,
      pilgrimIds: [PILGRIM_ID, OTHER_PILGRIM_ID],
      tripId: TRIP_ID,
    });

    expect(insertMock).toHaveBeenCalledWith([
      { group_id: GROUP_ID, pilgrim_id: PILGRIM_ID, trip_id: TRIP_ID },
      { group_id: GROUP_ID, pilgrim_id: OTHER_PILGRIM_ID, trip_id: TRIP_ID },
    ]);
  });

  it('does not call insert for an empty pilgrim id list', async () => {
    const { groupService } = await importRepository();

    const result = await groupService.batchAssignPilgrims({
      groupId: GROUP_ID,
      pilgrimIds: [],
      tripId: TRIP_ID,
    });

    expect(result).toEqual([]);
    expect(insertMock).not.toHaveBeenCalled();
  });
});
