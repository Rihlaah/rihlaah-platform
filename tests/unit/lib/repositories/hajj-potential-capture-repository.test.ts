import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  eraseHajjPotential,
  hajjPotentialExists,
  linkHajjPotential,
  saveHajjPotential,
} from '@/lib/repositories/hajj-potential-capture-repository';

// Card #860: the RPC names and parameters of the backend contract, and errors without typed data.

const rpc = vi.fn();
const maybeSingle = vi.fn();
const query = { select: vi.fn(), eq: vi.fn(), maybeSingle };
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ rpc, from: () => query }),
}));

const KEY = { seasonId: 'season-1', tokenHash: 'hash' };
const SAVE = { ...KEY, revision: 7, typed: { first_name: 'Anass' }, documents: null };
const PRIVATE_ERROR = {
  code: '23514',
  message: 'refused "Anass"',
  details: 'Failing row contains (Anass)',
};

beforeEach(() => {
  rpc.mockReset().mockResolvedValue({ data: null, error: null });
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
});

describe('hajj potential capture repository', () => {
  it('saves', async () => {
    await expect(saveHajjPotential(SAVE)).resolves.toBe('saved');
    expect(rpc).toHaveBeenCalledWith('rpc_save_hajj_potential', {
      p_season_id: 'season-1',
      p_token_hash: 'hash',
      p_revision: 7,
      p_typed: { first_name: 'Anass' },
      p_documents: null,
    });
  });

  it.each([
    ['SEASON_NOT_FOUND', 'season_not_found'],
    ['INVALID_DOCUMENT_PATH', 'invalid_documents'],
  ])('maps %s', async (message, result) => {
    rpc.mockResolvedValue({ data: null, error: { message } });
    await expect(saveHajjPotential(SAVE)).resolves.toBe(result);
  });

  it('erases and links', async () => {
    await eraseHajjPotential(KEY);
    await linkHajjPotential(KEY, 'reg-1');
    const key = { p_season_id: 'season-1', p_token_hash: 'hash' };
    expect(rpc.mock.calls).toEqual([
      ['rpc_erase_hajj_potential', key],
      ['rpc_link_hajj_potential', { ...key, p_registration_id: 'reg-1' }],
    ]);
  });

  it('knows whether the entry exists', async () => {
    maybeSingle.mockResolvedValueOnce({ data: { id: 'p-1' }, error: null });
    await expect(hajjPotentialExists(KEY)).resolves.toBe(true);
    maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    await expect(hajjPotentialExists(KEY)).resolves.toBe(false);
  });

  it('never repeats what the visitor typed in an error', async () => {
    rpc.mockResolvedValue({ data: null, error: PRIVATE_ERROR });
    maybeSingle.mockResolvedValue({ data: null, error: PRIVATE_ERROR });
    for (const action of [
      () => saveHajjPotential(SAVE),
      () => eraseHajjPotential(KEY),
      () => linkHajjPotential(KEY, 'reg-1'),
      () => hajjPotentialExists(KEY),
    ]) {
      await expect(action()).rejects.toThrow(/failed \(23514\)$/);
    }
  });
});
