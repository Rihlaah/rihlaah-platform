import { describe, expect, it, vi } from 'vitest';

const countResult = vi.hoisted(() => ({ value: { count: 3 as number | null, error: null } }));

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
    countResult.value = { count: 3, error: null };
    await expect(fetchTravelerCount('bk-1', 1)).resolves.toBe(3);
  });

  it('falls back to pilgrims_count when the count is unavailable', async () => {
    countResult.value = { count: null, error: null };
    await expect(fetchTravelerCount('bk-1', 2)).resolves.toBe(2);
  });
});
