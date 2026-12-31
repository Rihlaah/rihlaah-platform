import { describe, expect, it } from 'vitest';

import {
  accommodationLinkPayload,
  cityOptions,
  findCityIdByName,
  hotelIdOptions,
  hotelOptions,
  stayHotelImageUrl,
} from '@/lib/utils/accommodation-options';

import type { Accommodation, City } from '@/lib/types';

function makeCity(overrides: Partial<City> = {}): City {
  return {
    id: 'city-1',
    name: 'Mekka',
    is_active: true,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeAccommodation(overrides: Partial<Accommodation> = {}): Accommodation {
  return {
    id: 'acc-1',
    city_id: 'city-1',
    name: 'Swissotel Makkah',
    address: null,
    image_url: null,
    distance_to_mosque_meters: null,
    stars: null,
    rating_score: null,
    rating_source: 'manual',
    is_active: true,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('cityOptions', () => {
  it('returns active cities sorted a-z', () => {
    const cities = [makeCity({ id: '1', name: 'Medina' }), makeCity({ id: '2', name: 'Jeddah' })];

    expect(cityOptions(cities, null)).toEqual([
      { value: 'Jeddah', label: 'Jeddah' },
      { value: 'Medina', label: 'Medina' },
    ]);
  });

  it('includes the currently stored city when it is not in the active list', () => {
    const cities = [makeCity({ id: '1', name: 'Mekka' })];

    expect(cityOptions(cities, 'Oud Jeddah')).toEqual([
      { value: 'Mekka', label: 'Mekka' },
      { value: 'Oud Jeddah', label: 'Oud Jeddah' },
    ]);
  });

  it('does not duplicate a stored city that is already active', () => {
    const cities = [makeCity({ id: '1', name: 'Mekka' })];

    expect(cityOptions(cities, 'Mekka')).toEqual([{ value: 'Mekka', label: 'Mekka' }]);
  });

  it('ignores an empty, null or undefined current city', () => {
    const cities = [makeCity({ id: '1', name: 'Mekka' })];

    expect(cityOptions(cities, '')).toHaveLength(1);
    expect(cityOptions(cities, null)).toHaveLength(1);
    expect(cityOptions(cities, undefined)).toHaveLength(1);
  });
});

describe('findCityIdByName', () => {
  const cities = [makeCity({ id: 'city-1', name: 'Mekka' })];

  it('matches an exact name', () => {
    expect(findCityIdByName(cities, 'Mekka')).toBe('city-1');
  });

  it('matches case-insensitively', () => {
    expect(findCityIdByName(cities, 'MEKKA')).toBe('city-1');
  });

  it('matches with surrounding whitespace trimmed', () => {
    expect(findCityIdByName(cities, '  mekka  ')).toBe('city-1');
  });

  it('returns null when no city matches', () => {
    expect(findCityIdByName(cities, 'Jeddah')).toBeNull();
  });
});

describe('hotelOptions', () => {
  const cities = [
    makeCity({ id: 'city-1', name: 'Mekka' }),
    makeCity({ id: 'city-2', name: 'Jeddah' }),
  ];
  const accommodations = [
    makeAccommodation({ id: 'a1', city_id: 'city-1', name: 'Swissotel Makkah' }),
    makeAccommodation({ id: 'a2', city_id: 'city-1', name: 'Conrad Makkah' }),
    makeAccommodation({ id: 'a3', city_id: 'city-2', name: 'Jeddah Hilton' }),
  ];

  it('returns only hotels for the matching city, sorted a-z', () => {
    expect(hotelOptions({ accommodations, cities, cityName: 'Mekka' })).toEqual([
      { value: 'Conrad Makkah', label: 'Conrad Makkah' },
      { value: 'Swissotel Makkah', label: 'Swissotel Makkah' },
    ]);
  });

  it('returns an empty array for a city with no active hotels', () => {
    const citiesWithoutHotels = [makeCity({ id: 'city-3', name: 'Medina' })];

    expect(
      hotelOptions({ accommodations, cities: citiesWithoutHotels, cityName: 'Medina' }),
    ).toEqual([]);
  });

  it('includes the currently stored hotel even when its city has no active hotels', () => {
    const citiesWithoutHotels = [makeCity({ id: 'city-3', name: 'Medina' })];

    expect(
      hotelOptions({
        accommodations,
        cities: citiesWithoutHotels,
        cityName: 'Medina',
        currentHotelName: 'Oud Hotel Medina',
      }),
    ).toEqual([{ value: 'Oud Hotel Medina', label: 'Oud Hotel Medina' }]);
  });

  it('does not duplicate a currently stored hotel that is already active', () => {
    expect(
      hotelOptions({
        accommodations,
        cities,
        cityName: 'Mekka',
        currentHotelName: 'Swissotel Makkah',
      }),
    ).toEqual([
      { value: 'Conrad Makkah', label: 'Conrad Makkah' },
      { value: 'Swissotel Makkah', label: 'Swissotel Makkah' },
    ]);
  });

  it('returns an empty array when the city name does not match any city', () => {
    expect(hotelOptions({ accommodations, cities, cityName: 'Onbekend' })).toEqual([]);
  });
});

// Card #787: a stay is linked to the hotel master data by id, so a renamed hotel keeps its image.
describe('accommodationLinkPayload', () => {
  const cities = [
    makeCity({ id: 'city-mekka', name: 'Mekka' }),
    makeCity({ id: 'city-medina', name: 'Medina' }),
  ];
  const accommodations = [
    makeAccommodation({ id: 'hotel-swiss', city_id: 'city-mekka', name: 'Swissotel Makkah' }),
    makeAccommodation({ id: 'hotel-pullman', city_id: 'city-medina', name: 'Pullman Zamzam' }),
  ];
  const lists = { accommodations, cities };

  it('links a hotel picked from the list of its city', () => {
    const payload = accommodationLinkPayload({
      ...lists,
      current: { city: 'Mekka', hotel_name: 'Swissotel Makkah' },
    });

    expect(payload).toEqual({ accommodation_id: 'hotel-swiss' });
  });

  it('matches the name ignoring case and surrounding spaces', () => {
    const payload = accommodationLinkPayload({
      ...lists,
      current: { city: ' mekka ', hotel_name: '  swissotel makkah ' },
    });

    expect(payload).toEqual({ accommodation_id: 'hotel-swiss' });
  });

  it('does not link a hotel of another city with the same name', () => {
    const payload = accommodationLinkPayload({
      ...lists,
      current: { city: 'Medina', hotel_name: 'Swissotel Makkah' },
    });

    expect(payload).toEqual({ accommodation_id: null });
  });

  it('clears the link for a hotel that is not in the list', () => {
    const payload = accommodationLinkPayload({
      ...lists,
      current: { city: 'Mekka', hotel_name: 'Mijn eigen hotel' },
    });

    expect(payload).toEqual({ accommodation_id: null });
  });

  it('clears the link when the hotel was reset after a city change', () => {
    const payload = accommodationLinkPayload({
      ...lists,
      current: { city: 'Medina', hotel_name: '' },
      stored: { city: 'Mekka', hotel_name: 'Swissotel Makkah' },
    });

    expect(payload).toEqual({ accommodation_id: null });
  });

  it('moves the link to the newly picked hotel', () => {
    const payload = accommodationLinkPayload({
      ...lists,
      current: { city: 'Medina', hotel_name: 'Pullman Zamzam' },
      stored: { city: 'Mekka', hotel_name: 'Swissotel Makkah' },
    });

    expect(payload).toEqual({ accommodation_id: 'hotel-pullman' });
  });

  it('leaves the stored link alone when the stay did not change and its hotel is no longer listed', () => {
    const payload = accommodationLinkPayload({
      ...lists,
      current: { city: 'Mekka', hotel_name: 'Oud hotel (inactief)' },
      stored: { city: 'Mekka', hotel_name: 'Oud hotel (inactief)' },
    });

    expect(payload).toEqual({});
  });
});

describe('stayHotelImageUrl', () => {
  const cities = [makeCity()];
  const hotel = makeAccommodation({ image_url: 'https://example.test/a.jpg' });

  it('uses the image of the linked hotel, whatever the stay text says', () => {
    const stay = { city: 'Mekka', hotel_name: 'Other text', accommodation_id: 'acc-1' };
    expect(stayHotelImageUrl({ accommodations: [hotel], cities, stay })).toBe(
      'https://example.test/a.jpg',
    );
  });

  it('finds an unlinked stay by city and name', () => {
    const stay = { city: 'Mekka', hotel_name: ' swissotel  makkah ' };
    expect(stayHotelImageUrl({ accommodations: [hotel], cities, stay })).toBe(
      'https://example.test/a.jpg',
    );
  });

  it('is null for a hotel without an image or a free-text stay', () => {
    const noImage = makeAccommodation({ image_url: null });
    const linked = { city: 'Mekka', hotel_name: 'x', accommodation_id: 'acc-1' };
    const free = { city: 'Mekka', hotel_name: 'Eigen hotel' };
    expect(stayHotelImageUrl({ accommodations: [noImage], cities, stay: linked })).toBeNull();
    expect(stayHotelImageUrl({ accommodations: [hotel], cities, stay: free })).toBeNull();
  });
});

describe('hotelIdOptions', () => {
  const hotel = (id: string, name: string, cityId: string) =>
    ({ id, name, city_id: cityId }) as Accommodation;
  const accommodations = [hotel('2', 'Voco', 'mekka'), hotel('1', 'Anjum', 'mekka')];

  it('lists the hotels of one city by name, keyed on their id', () => {
    expect(hotelIdOptions({ accommodations, cityId: 'mekka' })).toEqual([
      { value: '1', label: 'Anjum' },
      { value: '2', label: 'Voco' },
    ]);
    expect(hotelIdOptions({ accommodations, cityId: '' })).toEqual([]);
  });

  it('keeps the chosen hotel when it is no longer in the list', () => {
    const current = { id: '9', label: 'Oud Hotel' };

    expect(hotelIdOptions({ accommodations, cityId: 'medina', current })).toEqual([
      { value: '9', label: 'Oud Hotel' },
    ]);
  });
});
