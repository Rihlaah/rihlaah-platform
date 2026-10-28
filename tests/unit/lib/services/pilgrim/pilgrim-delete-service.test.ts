import { beforeEach, describe, expect, it, vi } from 'vitest';

const PILGRIM_ID = '00000000-0000-0000-0000-00000000bbbb';

interface FakeState {
  linkedBookingRows: unknown[];
  deletedTables: string[];
}

const state: FakeState = { linkedBookingRows: [], deletedTables: [] };

function makeBuilder(table: string, isDelete = false) {
  const builder: Record<string, unknown> = {};
  const chain = () => builder;
  for (const method of ['select', 'eq', 'in', 'or', 'limit']) {
    builder[method] = chain;
  }
  builder.delete = () => {
    state.deletedTables.push(table);
    return makeBuilder(table, true);
  };
  builder.single = async () => ({
    data: { id: PILGRIM_ID, auth_user_id: null, organization_id: 'org-1', profile_photo_url: null },
    error: null,
  });
  builder.then = (resolve: (value: unknown) => unknown) =>
    resolve({ data: rowsFor(table, isDelete), error: null });
  return builder;
}

function rowsFor(table: string, isDelete: boolean): unknown[] {
  if (isDelete) {
    return [];
  }
  return table === 'booking_pilgrims' || table === 'bookings' ? state.linkedBookingRows : [];
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: (table: string) => makeBuilder(table) }),
}));

beforeEach(() => {
  state.linkedBookingRows = [];
  state.deletedTables = [];
});

describe('deletePilgrim', () => {
  it('refuses a pilgrim that has a booking and deletes nothing', async () => {
    state.linkedBookingRows = [{ id: 'booking-1' }];
    const { deletePilgrim, PilgrimHasBookingError } =
      await import('@/lib/services/pilgrim/pilgrim-delete-service');

    await expect(deletePilgrim(PILGRIM_ID)).rejects.toBeInstanceOf(PilgrimHasBookingError);
    expect(state.deletedTables).toEqual([]);
  });

  it('deletes a pilgrim without bookings', async () => {
    const { deletePilgrim } = await import('@/lib/services/pilgrim/pilgrim-delete-service');

    await deletePilgrim(PILGRIM_ID);

    expect(state.deletedTables).toContain('pilgrims');
  });
});
