import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchCompletionSpokenLanguages } from '@/lib/services/booking/completion-spoken-languages';
import { SPOKEN_LANGUAGE_CODES } from '@/lib/spoken-languages';

const rpc = vi.fn();

vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({ rpc }) }));

describe('fetchCompletionSpokenLanguages (card #735)', () => {
  beforeEach(() => rpc.mockReset());

  it('returns the effective list of the completion view', async () => {
    rpc.mockResolvedValue({
      data: { is_partial: false, booking_pilgrim_ids: [], spoken_languages: ['nl', 'ar'] },
      error: null,
    });
    await expect(fetchCompletionSpokenLanguages('tok')).resolves.toEqual(['nl', 'ar']);
    expect(rpc).toHaveBeenCalledWith('rpc_booking_completion_view', { p_token: 'tok' });
  });

  it('keeps display order and drops unknown codes', async () => {
    rpc.mockResolvedValue({ data: { spoken_languages: ['ar', 'zz', 'nl'] }, error: null });
    await expect(fetchCompletionSpokenLanguages('tok')).resolves.toEqual(['nl', 'ar']);
  });

  it('offers the whole master list when the view has no list (older backend)', async () => {
    rpc.mockResolvedValue({ data: { is_partial: false }, error: null });
    await expect(fetchCompletionSpokenLanguages('tok')).resolves.toEqual([
      ...SPOKEN_LANGUAGE_CODES,
    ]);
  });

  it('offers the whole master list when the RPC fails', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    await expect(fetchCompletionSpokenLanguages('tok')).resolves.toEqual([
      ...SPOKEN_LANGUAGE_CODES,
    ]);
  });
});
