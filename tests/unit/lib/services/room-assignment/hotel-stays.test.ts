import { describe, expect, it } from 'vitest';

import {
  findUpgradeStayId,
  listKeptPilgrims,
  listUnplacedPilgrims,
} from '@/lib/services/room-assignment/hotel-stays';

import type { PilgrimStay, UpgradeStay } from '@/lib/services/room-assignment/hotel-stays';

const HOTELS = [
  { id: 'voco', upgradeOfId: null },
  { id: 'address', upgradeOfId: 'voco' },
  { id: 'medina', upgradeOfId: null },
];

function stay(pilgrimId: string, overrides: Partial<PilgrimStay> = {}): PilgrimStay {
  return {
    pilgrimId,
    stayAccommodationId: 'voco',
    bookedAccommodationId: 'voco',
    actualAccommodationId: 'voco',
    hasBed: true,
    otherHotelConfirmed: false,
    ...overrides,
  };
}

const UPGRADE_STAY: UpgradeStay = {
  stayId: 'voco',
  stays: [
    stay('upgraded', { bookedAccommodationId: 'address', actualAccommodationId: 'address' }),
    stay('standard'),
    stay('moved', { actualAccommodationId: 'address', otherHotelConfirmed: true }),
  ],
};

const PILGRIMS = ['upgraded', 'standard', 'moved', 'without-row'].map((id) => ({ id }));

function unplacedIds(accommodationId: string, placed: string[]): string[] {
  return listUnplacedPilgrims({
    pilgrims: PILGRIMS,
    upgradeStay: UPGRADE_STAY,
    accommodationId,
    placedPilgrimIds: placed,
  }).map((pilgrim) => pilgrim.id);
}

describe('findUpgradeStayId', () => {
  it('names the standard hotel for both hotels of the stay', () => {
    expect(findUpgradeStayId(HOTELS, 'voco')).toBe('voco');
    expect(findUpgradeStayId(HOTELS, 'address')).toBe('voco');
  });

  it('is null for a stay without an upgrade hotel', () => {
    expect(findUpgradeStayId(HOTELS, 'medina')).toBeNull();
    expect(findUpgradeStayId([], 'voco')).toBeNull();
  });
});

describe('listUnplacedPilgrims ("Niet geplaatst")', () => {
  it('lists only the pilgrims who booked this hotel', () => {
    expect(unplacedIds('address', [])).toEqual(['upgraded']);
    expect(unplacedIds('voco', [])).toEqual(['standard', 'moved', 'without-row']);
  });

  it('leaves out a pilgrim with a room in any hotel of the stay', () => {
    expect(unplacedIds('voco', ['moved', 'standard'])).toEqual(['without-row']);
  });

  it('lists every unplaced pilgrim on a stay with one hotel', () => {
    const unplaced = listUnplacedPilgrims({
      pilgrims: PILGRIMS,
      upgradeStay: null,
      accommodationId: 'medina',
      placedPilgrimIds: ['standard'],
    });

    expect(unplaced.map((pilgrim) => pilgrim.id)).toEqual(['upgraded', 'moved', 'without-row']);
  });
});

describe('listKeptPilgrims (confirmation dialog)', () => {
  it('names the deliberately placed pilgrims with their booked and actual hotel', () => {
    expect(listKeptPilgrims(PILGRIMS, UPGRADE_STAY)).toEqual([
      { pilgrim: { id: 'moved' }, bookedAccommodationId: 'voco', actualAccommodationId: 'address' },
    ]);
  });

  it('is empty on a stay with one hotel', () => {
    expect(listKeptPilgrims(PILGRIMS, null)).toEqual([]);
  });
});
