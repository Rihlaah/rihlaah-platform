import { describe, expect, it } from 'vitest';

import {
  cityTimeZone,
  resolveAccommodationFormZone,
  resolveTransportFormZone,
  withStorableZone,
  zoneFieldPayload,
} from '@/lib/utils/time-zone/item-zones';

const AMSTERDAM = 'Europe/Amsterdam';
const RIYADH = 'Asia/Riyadh';
const ISTANBUL = 'Europe/Istanbul';

const CITIES = [
  { name: 'Mekka', time_zone: RIYADH },
  { name: 'Medina', time_zone: RIYADH },
  { name: 'Istanbul', time_zone: ISTANBUL },
  { name: 'Nieuwestad', time_zone: null },
];

const STAYS = [
  { city: 'Mekka', check_in_date: '2026-12-05', check_out_date: '2026-12-12', time_zone: RIYADH },
];

describe('cityTimeZone', () => {
  it('finds the zone of a city by name, ignoring case and spaces', () => {
    expect(cityTimeZone(CITIES, ' mekka ')).toBe(RIYADH);
    expect(cityTimeZone(CITIES, 'ISTANBUL')).toBe(ISTANBUL);
  });

  it('is null for an unknown city or a city without a zone', () => {
    expect(cityTimeZone(CITIES, 'Rotterdam')).toBeNull();
    expect(cityTimeZone(CITIES, 'Nieuwestad')).toBeNull();
    expect(cityTimeZone(CITIES, '')).toBeNull();
  });
});

describe('resolveAccommodationFormZone', () => {
  it('shows the stored zone of the stay', () => {
    expect(
      resolveAccommodationFormZone({
        storedZone: ISTANBUL,
        city: 'Mekka',
        cities: CITIES,
        deviceZone: AMSTERDAM,
      }),
    ).toBe(ISTANBUL);
  });

  it('derives the zone from the city when the stay has none', () => {
    expect(
      resolveAccommodationFormZone({
        storedZone: null,
        city: 'Medina',
        cities: CITIES,
        deviceZone: AMSTERDAM,
      }),
    ).toBe(RIYADH);
  });

  it('falls back to the device zone when the city has no zone either', () => {
    expect(
      resolveAccommodationFormZone({
        storedZone: null,
        city: 'Nieuwestad',
        cities: CITIES,
        deviceZone: 'Asia/Jakarta',
      }),
    ).toBe('Asia/Jakarta');
  });
});

describe('resolveTransportFormZone', () => {
  it('shows the stored zone of the transfer', () => {
    expect(
      resolveTransportFormZone({
        storedZone: ISTANBUL,
        date: '2026-12-06',
        stays: STAYS,
        deviceZone: AMSTERDAM,
      }),
    ).toBe(ISTANBUL);
  });

  it('takes the zone of the stay on that date when the transfer has none', () => {
    expect(
      resolveTransportFormZone({
        storedZone: null,
        date: '2026-12-06',
        stays: STAYS,
        deviceZone: AMSTERDAM,
      }),
    ).toBe(RIYADH);
  });

  it('falls back to the device zone when no stay covers the date', () => {
    expect(
      resolveTransportFormZone({
        storedZone: null,
        date: '2026-12-20',
        stays: STAYS,
        deviceZone: 'Asia/Jakarta',
      }),
    ).toBe('Asia/Jakarta');
  });
});

describe('zoneFieldPayload', () => {
  it('sends a zone the server would store', () => {
    expect(zoneFieldPayload(RIYADH)).toEqual({ time_zone: RIYADH });
  });

  it('leaves the field out for an empty zone or one the server would refuse', () => {
    expect(zoneFieldPayload('')).toEqual({});
    expect(zoneFieldPayload(null)).toEqual({});
    expect(zoneFieldPayload(undefined)).toEqual({});
    expect(zoneFieldPayload('GMT+3')).toEqual({});
  });
});

describe('withStorableZone', () => {
  it('keeps a storable zone and every other field', () => {
    expect(withStorableZone({ id: 'a', route_name: 'Bus', time_zone: RIYADH })).toEqual({
      id: 'a',
      route_name: 'Bus',
      time_zone: RIYADH,
    });
  });

  it('drops an empty zone so the server keeps or derives its own', () => {
    expect(withStorableZone({ id: 'a', time_zone: '' })).toEqual({ id: 'a' });
    expect(withStorableZone({ id: 'a', time_zone: null })).toEqual({ id: 'a' });
    expect(withStorableZone({ id: 'a' })).toEqual({ id: 'a' });
  });
});
