import { describe, expect, it, vi } from 'vitest';

const countResult = vi.hoisted(() => ({ value: { count: null as number | null, error: null } }));
const THREE_TRAVELERS = 3;

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({ eq: async () => countResult.value }),
    }),
  }),
}));

const { fetchTravelerCount } = await import('@/lib/services/booking/booking-traveler-count');

describe('fetchTravelerCount (card #451)', () => {
  it('counts every traveller row, bedless children included', async () => {
    countResult.value = { count: THREE_TRAVELERS, error: null };
    await expect(fetchTravelerCount('bk-1', 1)).resolves.toBe(THREE_TRAVELERS);
  });

  it('falls back to pilgrims_count when the count is unavailable', async () => {
    countResult.value = { count: null, error: null };
    await expect(fetchTravelerCount('bk-1', 2)).resolves.toBe(2);
  });
});
