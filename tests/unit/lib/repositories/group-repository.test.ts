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

// Set by an individual test to force the next Supabase call to resolve with
// an error instead of data — covers the reportRepositoryError + rethrow path
// on the `create` / `update` / `delete` mutations.
let errorToReturn: { code: string; message: string; details: string; hint: string | null } | null =
  null;

function makeInsertResult(singleData: Record<string, unknown>, listData: unknown[]) {
  const result: PromiseLike<{ data: unknown; error: unknown }> & {
    single: () => Promise<{ data: unknown; error: unknown }>;
  } = {
    single: () =>
      Promise.resolve(
        errorToReturn ? { data: null, error: errorToReturn } : { data: singleData, error: null },
      ),
    then: (resolve, reject) =>
      Promise.resolve(
        errorToReturn ? { data: null, error: errorToReturn } : { data: listData, error: null },
      ).then(resolve, reject),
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

// Chainable stand-in for the `.update(...).eq(...).select().single()` and
// `.delete().eq(...)` call shapes used by groupService.update/delete.
function makeChain(finalData: unknown) {
  const chain: {
    eq: () => typeof chain;
    select: () => typeof chain;
    single: () => Promise<{ data: unknown; error: unknown }>;
    then: PromiseLike<{ data: unknown; error: unknown }>['then'];
  } = {
    eq: () => chain,
    select: () => chain,
    single: () =>
      Promise.resolve(
        errorToReturn ? { data: null, error: errorToReturn } : { data: finalData, error: null },
      ),
    then: (resolve, reject) =>
      Promise.resolve(
        errorToReturn ? { data: null, error: errorToReturn } : { data: finalData, error: null },
      ).then(resolve, reject),
  };
  return chain;
}

const updateMock = vi.fn((payload: Record<string, unknown>) =>
  makeChain({ id: GROUP_ID, ...payload }),
);
const deleteMock = vi.fn(() => makeChain(null));

const fromMock = vi.fn((_table: string) => ({
  insert: insertMock,
  update: updateMock,
  delete: deleteMock,
}));

vi.mock('@/lib/supabase/client', () => ({
  supabase: { from: (table: string) => fromMock(table) },
}));

beforeEach(() => {
  insertMock.mockClear();
  updateMock.mockClear();
  deleteMock.mockClear();
  fromMock.mockClear();
  errorToReturn = null;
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

const PGRST116_ERROR = {
  code: 'PGRST116',
  message: 'JSON object requested, multiple (or no) rows returned',
  details: 'The result contains 0 rows',
  hint: null,
};

describe('groupService.update error reporting', () => {
  it('reports the structured error and rejects with a Database error', async () => {
    errorToReturn = PGRST116_ERROR;
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { groupService } = await importRepository();

    await expect(groupService.update(GROUP_ID, { group_name: 'Renamed' })).rejects.toThrow(
      /^Database error:/,
    );

    expect(consoleErrorSpy).toHaveBeenCalledWith(
      '[repository] group-repository.update',
      PGRST116_ERROR,
    );

    consoleErrorSpy.mockRestore();
  });
});

describe('groupService.create error reporting', () => {
  it('reports the structured error and rejects with a Database error', async () => {
    errorToReturn = PGRST116_ERROR;
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { groupService } = await importRepository();

    await expect(groupService.create({ trip_id: TRIP_ID, group_name: 'Groep 1' })).rejects.toThrow(
      /^Database error:/,
    );

    expect(consoleErrorSpy).toHaveBeenCalledWith(
      '[repository] group-repository.create',
      PGRST116_ERROR,
    );

    consoleErrorSpy.mockRestore();
  });
});

describe('groupService.delete error reporting', () => {
  it('reports the structured error and rejects with a Database error', async () => {
    errorToReturn = PGRST116_ERROR;
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { groupService } = await importRepository();

    await expect(groupService.delete(GROUP_ID)).rejects.toThrow(/^Database error:/);

    expect(consoleErrorSpy).toHaveBeenCalledWith(
      '[repository] group-repository.delete',
      PGRST116_ERROR,
    );

    consoleErrorSpy.mockRestore();
  });
});
