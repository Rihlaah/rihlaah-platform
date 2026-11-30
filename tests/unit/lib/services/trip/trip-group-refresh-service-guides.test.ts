import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #610 (AC 7): automatic group creation links the trip's lead guide to
// group 1 through group_guides; without a lead guide group 1 has no guides.

type Row = Record<string, unknown>;

const TRIP_ID = 'trip-1';
let tripRow: Row = {};
const inserts: { table: string; payload: unknown }[] = [];

function resolved(data: unknown) {
  const result = { data, error: null };
  const chain: Record<string, unknown> = {
    select: () => chain,
    eq: () => chain,
    in: () => chain,
    single: () => Promise.resolve({ data: Array.isArray(data) ? data[0] : data, error: null }),
    maybeSingle: () => Promise.resolve({ data: null, error: null }),
    then: (resolve: (value: typeof result) => void) => resolve(result),
  };
  return chain;
}

function readRows(table: string): unknown {
  if (table === 'trips') {
    return tripRow;
  }
  if (table === 'trip_pilgrims') {
    return [{ pilgrim_id: 'p-1', booking_number: 'B1' }];
  }
  if (table === 'pilgrims') {
    return [{ id: 'p-1' }];
  }
  return [];
}

function insertInto(table: string, payload: Row) {
  inserts.push({ table, payload });
  return resolved(table === 'groups' ? { id: 'group-1', ...payload } : null);
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => ({
      select: () => resolved(readRows(table)),
      insert: (payload: Row) => insertInto(table, payload),
      delete: () => resolved(null),
    }),
  }),
}));

function insertsInto(table: string): unknown[] {
  return inserts.filter((entry) => entry.table === table).map((entry) => entry.payload);
}

beforeEach(() => {
  inserts.length = 0;
});

describe('refreshGroups and the lead guide', () => {
  it('links the lead guide to group 1 through group_guides', async () => {
    tripRow = {
      lead_guide_id: 'guide-1',
      organization_id: 'org-1',
      max_group_size: 15,
      status: 'planned',
      end_date: null,
    };
    const { refreshGroups } = await import('@/lib/services/trip/trip-group-refresh-service');

    await refreshGroups(TRIP_ID);

    expect(insertsInto('groups')).toEqual([
      { trip_id: TRIP_ID, group_name: 'Groep 1', max_pilgrims: 15 },
    ]);
    expect(insertsInto('group_guides')).toEqual([{ group_id: 'group-1', guide_id: 'guide-1' }]);
  });

  it('creates group 1 without guides when the trip has no lead guide', async () => {
    tripRow = {
      lead_guide_id: null,
      organization_id: 'org-1',
      max_group_size: 15,
      status: 'planned',
      end_date: null,
    };
    const { refreshGroups } = await import('@/lib/services/trip/trip-group-refresh-service');

    await refreshGroups(TRIP_ID);

    expect(insertsInto('groups')).toHaveLength(1);
    expect(insertsInto('group_guides')).toEqual([]);
  });
});
