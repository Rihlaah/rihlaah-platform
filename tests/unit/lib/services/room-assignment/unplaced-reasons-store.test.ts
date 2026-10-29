import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { UnassignedReason } from '@/lib/services/room-assignment/types';

const ACCOMMODATION_ID = 'acc-1';

const rpcMock = vi.fn();
const deleteEqMock = vi.fn();
const insertMock = vi.fn();

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    rpc: rpcMock,
    from: () => ({
      delete: () => ({ eq: deleteEqMock }),
      insert: insertMock,
    }),
  }),
}));

const { replaceUnplacedReasons, toStoredUnplacedReasons } =
  await import('@/lib/services/room-assignment/unplaced-reasons-store');

const GENDER_REASON: UnassignedReason = {
  pilgrim_id: 'p1',
  reason_code: 'NO_ROOM_FOR_GENDER',
  room_type: '2-persoons',
  gender: 'female',
};

const STORED = [{ pilgrim_id: 'p1', reason: 'Geen kamer voor vrouwen beschikbaar.' }];

beforeEach(() => {
  rpcMock.mockReset();
  deleteEqMock.mockReset().mockResolvedValue({ error: null });
  insertMock.mockReset().mockResolvedValue({ error: null });
});

describe('toStoredUnplacedReasons', () => {
  it('stores the Dutch sentence per pilgrim', () => {
    expect(toStoredUnplacedReasons([GENDER_REASON])).toEqual(STORED);
  });
});

describe('replaceUnplacedReasons', () => {
  it('replaces the reasons in one RPC call', async () => {
    rpcMock.mockResolvedValue({ error: null });

    await replaceUnplacedReasons(ACCOMMODATION_ID, [GENDER_REASON]);

    expect(rpcMock).toHaveBeenCalledWith('rpc_replace_unassigned_pilgrim_reasons', {
      p_accommodation_id: ACCOMMODATION_ID,
      p_reasons: STORED,
    });
    expect(deleteEqMock).not.toHaveBeenCalled();
  });

  it('falls back to delete + insert while the RPC is not deployed', async () => {
    rpcMock.mockResolvedValue({ error: { code: 'PGRST202', message: 'not found' } });

    await replaceUnplacedReasons(ACCOMMODATION_ID, [GENDER_REASON]);

    expect(deleteEqMock).toHaveBeenCalledWith('accommodation_id', ACCOMMODATION_ID);
    expect(insertMock).toHaveBeenCalledWith([{ ...STORED[0], accommodation_id: ACCOMMODATION_ID }]);
  });

  it('only clears when nothing is unplaced (fallback)', async () => {
    rpcMock.mockResolvedValue({ error: { code: 'PGRST202', message: 'not found' } });

    await replaceUnplacedReasons(ACCOMMODATION_ID, []);

    expect(deleteEqMock).toHaveBeenCalled();
    expect(insertMock).not.toHaveBeenCalled();
  });

  it('throws on any other RPC error', async () => {
    rpcMock.mockResolvedValue({ error: { code: '42501', message: 'denied' } });

    await expect(replaceUnplacedReasons(ACCOMMODATION_ID, [])).rejects.toThrow();
    expect(deleteEqMock).not.toHaveBeenCalled();
  });
});
