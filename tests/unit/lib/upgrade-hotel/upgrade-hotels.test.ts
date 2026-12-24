import { describe, expect, it } from 'vitest';

import {
  missingUpgradeRoomTypes,
  standardHotels,
  stayHotelLabel,
  stayLabelOf,
  stayRouteName,
  upgradeHotelsOf,
  withUpgradeStays,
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

describe('the name of a stay in a new transport route', () => {
  it('names both hotels, else the hotel, else the city, else the fallback', () => {
    const city = { city: 'Mekka', hotel_name: 'VOCO', upgrade_hotel_name: 'The Address' };

    expect(stayRouteName(city, 'Hotel Stad 2')).toBe('VOCO / The Address');
    expect(stayRouteName({ ...city, upgrade_hotel_name: undefined }, 'Hotel Stad 2')).toBe('VOCO');
    expect(stayRouteName({ city: 'Mekka', hotel_name: '' }, 'Hotel Stad 2')).toBe('Mekka');
    expect(stayRouteName(undefined, 'Hotel Stad 2')).toBe('Hotel Stad 2');
  });
});

describe('the stay of an upgrade extra (card #811)', () => {
  const upgrade = {
    name: 'The Address',
    category: 'hotel_upgrade',
    trip_accommodation_id: 'address',
  };

  it('names the standard hotel an upgrade extra belongs to', () => {
    expect(withUpgradeStays([upgrade], stays)).toEqual([{ ...upgrade, upgrade_stay_id: 'voco' }]);
  });

  it('leaves another extra and an upgrade without a known hotel as they are', () => {
    const dinner = { name: 'Diner', category: 'dinner' };
    const unknown = { ...upgrade, trip_accommodation_id: 'gone' };

    expect(withUpgradeStays([dinner, unknown], stays)).toEqual([dinner, unknown]);
  });
});
