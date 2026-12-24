import { describe, expect, it } from 'vitest';

import {
  findSideBySideHotels,
  missingRoomType,
  otherHotelCandidates,
  planDrop,
} from '@/lib/services/room-assignment/stay-board';

import type { PilgrimStay, UpgradeStay } from '@/lib/services/room-assignment/hotel-stays';

const HOTELS = [
  { id: 'med', hotel_name: 'Anwar', city: 'Medina', upgrade_of_id: null },
  { id: 'voco', hotel_name: 'VOCO', city: 'Mekka', upgrade_of_id: null },
  { id: 'addr', hotel_name: 'The Address', city: 'Mekka', upgrade_of_id: 'voco' },
];

function stay(pilgrimId: string, booked: string, extra: Partial<PilgrimStay> = {}): PilgrimStay {
  return {
    pilgrimId,
    stayAccommodationId: 'voco',
    bookedAccommodationId: booked,
    actualAccommodationId: booked,
    hasBed: true,
    otherHotelConfirmed: false,
    ...extra,
  };
}

const UPGRADE_STAY: UpgradeStay = {
  stayId: 'voco',
  stays: [stay('adam', 'voco'), stay('yusuf', 'addr')],
};

describe('findSideBySideHotels', () => {
  it('gives the standard hotel and its upgrade hotel for either of them', () => {
    const expected = [
      { id: 'voco', name: 'VOCO', city: 'Mekka', isUpgrade: false },
      { id: 'addr', name: 'The Address', city: 'Mekka', isUpgrade: true },
    ];
    expect(findSideBySideHotels(HOTELS, 'voco')).toEqual(expected);
    expect(findSideBySideHotels(HOTELS, 'addr')).toEqual(expected);
  });

  it('gives nothing for a city with one hotel', () => {
    expect(findSideBySideHotels(HOTELS, 'med')).toBeNull();
    expect(findSideBySideHotels(HOTELS, 'unknown')).toBeNull();
  });
});

describe('planDrop', () => {
  const drop = { upgradeStay: UPGRADE_STAY, hotelId: 'voco', roomId: 'r412', placement: null };

  it('assigns a pilgrim of the booked hotel without a question', () => {
    expect(planDrop({ ...drop, pilgrimId: 'adam' })).toEqual({ kind: 'assign', confirmed: false });
  });

  it('asks before a room in the other hotel', () => {
    expect(planDrop({ ...drop, pilgrimId: 'yusuf' })).toEqual({ kind: 'confirm' });
  });

  it('does nothing on the room the pilgrim is in', () => {
    const placement = { hotelId: 'voco', roomId: 'r412' };
    expect(planDrop({ ...drop, pilgrimId: 'adam', placement })).toEqual({ kind: 'none' });
  });

  it('keeps the confirmation when a deviating pilgrim changes room in the same hotel', () => {
    const upgradeStay = {
      stayId: 'voco',
      stays: [stay('fatima', 'voco', { actualAccommodationId: 'addr', otherHotelConfirmed: true })],
    };
    const placement = { hotelId: 'addr', roomId: 'r901' };
    expect(
      planDrop({ upgradeStay, pilgrimId: 'fatima', hotelId: 'addr', roomId: 'r902', placement }),
    ).toEqual({ kind: 'assign', confirmed: true });
  });

  it('leaves it to the server when the stays are not known', () => {
    expect(planDrop({ ...drop, upgradeStay: null, pilgrimId: 'adam' })).toEqual({
      kind: 'assign',
      confirmed: false,
    });
  });
});

describe('otherHotelCandidates', () => {
  it('lists who booked another hotel and is not in a room here', () => {
    const pilgrims = [{ id: 'adam' }, { id: 'yusuf' }, { id: 'new' }];
    const input = { pilgrims, upgradeStay: UPGRADE_STAY, hotelId: 'addr' };
    expect(otherHotelCandidates({ ...input, placedHereIds: new Set() })).toEqual([
      { id: 'adam' },
      { id: 'new' },
    ]);
    expect(otherHotelCandidates({ ...input, placedHereIds: new Set(['adam']) })).toEqual([
      { id: 'new' },
    ]);
  });
});

describe('missingRoomType', () => {
  it('names the booked room type that the hotel does not have', () => {
    expect(missingRoomType('4-persoons', ['2-persoons'])).toBe('4-persoons');
    expect(missingRoomType('2-persoons', ['2-persoons'])).toBeNull();
    expect(missingRoomType(null, ['2-persoons'])).toBeNull();
    expect(missingRoomType('4-persoons', [])).toBeNull();
  });
});
