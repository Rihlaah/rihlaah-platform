import { describe, expect, it, vi } from 'vitest';

import { saveTripStays, UpgradeHotelMissingError } from '@/lib/helpers/save-trip-stays';

import type { StayFormRow, StayWriter } from '@/lib/helpers/save-trip-stays';

const voco: StayFormRow = { id: 'voco', city: 'Mekka', hotel_name: 'VOCO' };
const address: StayFormRow = {
  id: 'address',
  city: 'Mekka',
  hotel_name: 'The Address',
  upgrade_of_id: 'voco',
};

function writer(log: string[]): StayWriter {
  return {
    remove: vi.fn(async (id: string) => {
      log.push(`remove ${id}`);
    }),
    saveStandard: vi.fn(async (row: StayFormRow) => {
      log.push(`standard ${row.id}`);
      return row.id.startsWith('new-') ? 'created' : row.id;
    }),
    createUpgrade: vi.fn(async (hotel) => {
      log.push(`create ${hotel.hotel_name} under ${hotel.upgrade_of_id}`);
    }),
    updateUpgrade: vi.fn(async (id: string, hotel) => {
      log.push(`update ${id} ${hotel.hotel_name}`);
    }),
    linkFor: () => ({}),
  };
}

async function save(rows: StayFormRow[], deletedIds: string[] = [], stored = [voco, address]) {
  const log: string[] = [];
  await saveTripStays({ rows, deletedIds, stored, writer: writer(log) });
  return log;
}

describe('saving the stays of a trip with upgrade hotels (card #801)', () => {
  it('saves a trip without upgrade hotels as before', async () => {
    expect(await save([voco], [], [voco])).toEqual(['standard voco']);
  });

  it('writes an upgrade hotel only when its hotel changed', async () => {
    expect(await save([voco, address])).toEqual(['standard voco']);
    expect(await save([voco, { ...address, hotel_name: 'Fairmont' }])).toEqual([
      'standard voco',
      'update address Fairmont',
    ]);
  });

  it('hangs a new upgrade hotel under its just created standard hotel', async () => {
    const rows = [
      { id: 'new-1', city: 'Mekka', hotel_name: 'VOCO' },
      { id: 'new-upgrade-1', hotel_name: 'The Address', upgrade_of_id: 'new-1' },
    ];

    expect(await save(rows, [], [])).toEqual([
      'standard new-1',
      'create The Address under created',
    ]);
  });

  it('deletes before writing, upgrade hotels first', async () => {
    expect(await save([], ['voco', 'address'])).toEqual(['remove address', 'remove voco']);
    expect((await save([voco], ['address']))[0]).toBe('remove address');
  });

  it('writes nothing when an upgrade hotel is not chosen', async () => {
    const log: string[] = [];
    const rows = [voco, { ...address, hotel_name: '' }];

    await expect(
      saveTripStays({ rows, deletedIds: [], stored: [voco], writer: writer(log) }),
    ).rejects.toBeInstanceOf(UpgradeHotelMissingError);
    expect(log).toEqual([]);
  });
});
