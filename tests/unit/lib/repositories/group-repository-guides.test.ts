import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #610: a group has zero or more guides through group_guides. The
// repository embeds them and saves them through the set_group_guides RPC.

const GROUP_ID = '00000000-0000-0000-0000-0000000000aa';
const TRIP_ID = '00000000-0000-0000-0000-0000000000bb';

let selectRows: unknown[] = [];
const selectMock = vi.fn((_query: string) => chain(selectRows));
const insertMock = vi.fn((payload: Record<string, unknown>) => chain({ id: GROUP_ID, ...payload }));
const updateMock = vi.fn((payload: Record<string, unknown>) => chain({ id: GROUP_ID, ...payload }));
const rpcMock = vi.fn((_name: string, _args: Record<string, unknown>) =>
  Promise.resolve({ data: [], error: null as { message: string } | null }),
);

function chain(data: unknown) {
  const result = { data, error: null };
  const self: Record<string, unknown> = {
    eq: () => self,
    order: () => self,
    select: () => self,
    single: () => Promise.resolve({ data: Array.isArray(data) ? data[0] : data, error: null }),
    then: (resolve: (value: typeof result) => void) => resolve(result),
  };
  return self;
}

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    from: () => ({ select: selectMock, insert: insertMock, update: updateMock }),
    rpc: (name: string, args: Record<string, unknown>) => rpcMock(name, args),
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  selectRows = [];
});

async function importRepository() {
  return (await import('@/lib/repositories/group-repository')).groupService;
}

describe('groupService reads', () => {
  it('embeds every guide through group_guides, sorted by name', async () => {
    selectRows = [
      {
        id: GROUP_ID,
        trip_id: TRIP_ID,
        group_name: 'Groep 1',
        group_guides: [
          { guide: { id: 'g-2', first_name: 'Yusuf', last_name: 'Demir' } },
          { guide: { id: 'g-1', first_name: 'Amina', last_name: 'Bakker' } },
          { guide: null },
        ],
        group_pilgrims: [],
      },
    ];
    const groupService = await importRepository();

    const [group] = await groupService.getByTripId(TRIP_ID);

    expect(String(selectMock.mock.calls[0][0])).toContain(
      'group_guides(guide:guides(id, first_name, last_name))',
    );
    expect(group.guides?.map((guide) => guide.id)).toEqual(['g-1', 'g-2']);
    expect(group).not.toHaveProperty('group_guides');
  });

  it('gives a group without guides an empty list', async () => {
    selectRows = [{ id: GROUP_ID, trip_id: TRIP_ID, group_name: 'Groep 2', group_guides: [] }];
    const groupService = await importRepository();

    const [group] = await groupService.getSummariesByTripId(TRIP_ID);

    expect(group.guides).toEqual([]);
  });
});

describe('groupService writes', () => {
  it('creates a group and links the chosen guides', async () => {
    const groupService = await importRepository();

    await groupService.create({
      trip_id: TRIP_ID,
      group_name: 'Groep 3',
      guide_ids: ['g-1', 'g-2'],
    });

    expect(insertMock).toHaveBeenCalledWith({
      trip_id: TRIP_ID,
      group_name: 'Groep 3',
      max_pilgrims: 15,
    });
    expect(rpcMock).toHaveBeenCalledWith('set_group_guides', {
      p_group_id: GROUP_ID,
      p_guide_ids: ['g-1', 'g-2'],
    });
  });

  it('creates a group without guides without calling the RPC', async () => {
    const groupService = await importRepository();

    await groupService.create({ trip_id: TRIP_ID, group_name: 'Groep 4', guide_ids: [] });

    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('replaces the guides on save, also with an empty list', async () => {
    const groupService = await importRepository();

    await groupService.update(GROUP_ID, { group_name: 'Groep 1', guide_ids: [] });

    expect(updateMock.mock.calls[0][0]).not.toHaveProperty('guide_ids');
    expect(rpcMock).toHaveBeenCalledWith('set_group_guides', {
      p_group_id: GROUP_ID,
      p_guide_ids: [],
    });
  });

  it('keeps the guides when the update does not mention them', async () => {
    const groupService = await importRepository();

    await groupService.update(GROUP_ID, { group_name: 'Groep 1' });

    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('rejects when the RPC refuses a guide', async () => {
    rpcMock.mockResolvedValueOnce({
      data: [],
      error: { message: 'guide x is not in the organisation' },
    });
    const groupService = await importRepository();

    await expect(groupService.update(GROUP_ID, { guide_ids: ['g-x'] })).rejects.toThrow(
      'Database error: guide x is not in the organisation',
    );
  });
});
