import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeDb, type FakeDb, fakeSupabaseClient } from '../../../api/sites/fake-site-db';

// Card #802: the upgrade hotels of a trip, with the standard hotel and city of their stay.

const mocks = vi.hoisted(() => ({ db: null as FakeDb | null }));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));

const { fetchUpgradeStays } = await import('@/lib/repositories/hotel-stay-repository');

const VOCO = { id: 'voco', trip_id: 't1', hotel_name: 'VOCO', city: 'Mekka', upgrade_of_id: null };

beforeEach(() => {
  mocks.db = createFakeDb({
    trip_accommodations: [
      VOCO,
      { id: 'address', trip_id: 't1', hotel_name: 'The Address', upgrade_of_id: 'voco' },
    ],
  });
});

describe('fetchUpgradeStays', () => {
  it('gives each upgrade hotel with the standard hotel and city of its stay', async () => {
    expect(await fetchUpgradeStays('t1')).toEqual([
      {
        upgradeHotelId: 'address',
        upgradeHotelName: 'The Address',
        standardHotelName: 'VOCO',
        city: 'Mekka',
      },
    ]);
  });

  it('gives nothing when the hotels cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.db!.failing.add('trip_accommodations');

    expect(await fetchUpgradeStays('t1')).toEqual([]);
  });
});
