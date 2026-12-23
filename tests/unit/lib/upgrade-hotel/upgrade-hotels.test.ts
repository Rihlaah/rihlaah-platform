import { describe, expect, it } from 'vitest';

import {
  missingUpgradeRoomTypes,
  standardHotels,
  stayHotelLabel,
  stayLabelOf,
  upgradeHotelsOf,
} from '@/lib/utils/upgrade-hotels';

const stays = [
  { id: 'jayden', hotel_name: 'Jayden Hotel', upgrade_of_id: null },
  { id: 'voco', hotel_name: 'VOCO' },
  { id: 'address', hotel_name: 'The Address', upgrade_of_id: 'voco' },
];

describe('upgrade hotels (card #801)', () => {
  it('counts cities by standard hotels only', () => {
    expect(standardHotels(stays).map((stay) => stay.id)).toEqual(['jayden', 'voco']);
  });

  it('finds the upgrade hotels of a standard hotel', () => {
    expect(upgradeHotelsOf(stays, 'voco').map((stay) => stay.id)).toEqual(['address']);
    expect(upgradeHotelsOf(stays, 'jayden')).toEqual([]);
  });

  it('names both hotels of a stay', () => {
    expect(stayHotelLabel('VOCO', ['The Address'])).toBe('VOCO / The Address');
    expect(stayHotelLabel('VOCO', [''])).toBe('VOCO');
    expect(stayLabelOf(stays, 'voco')).toBe('VOCO / The Address');
    expect(stayLabelOf(stays, 'jayden')).toBe('Jayden Hotel');
  });

  it('lists the bookable room types the upgrade hotel lacks', () => {
    const standard = [
      { room_type: '2-persoons', is_bookable: true },
      { room_type: '3-persoons', is_bookable: false },
      { room_type: '4-persoons', is_bookable: true },
    ];
    const upgrade = [
      { room_type: '2-persoons', is_bookable: true },
      { room_type: '4-persoons', is_bookable: false },
    ];
    expect(missingUpgradeRoomTypes(standard, upgrade)).toEqual(['4-persoons']);
    expect(missingUpgradeRoomTypes(standard, standard)).toEqual([]);
  });
});
