import { describe, expect, it } from 'vitest';

import { stay, wizard } from './wizard-fixtures';

import { withTransportChoice } from '@/app/dashboard/organisator/reizen/nieuw/domain/schedule';
import {
  withAddedCity,
  withCity,
  withHotel,
  withoutCity,
  withTripType,
} from '@/app/dashboard/organisator/reizen/nieuw/domain/stays';

const withUpgrade = () =>
  wizard({
    cities: [{ ...stay('Medina', 4), upgrade_hotel_name: 'Anwar' }, stay('Mekka', 5)],
  });

describe('choosing a city or hotel', () => {
  it('drops the hotels of the previous city and keeps the nights', () => {
    expect(withCity(withUpgrade(), 0, 'Jeddah').cities[0]).toMatchObject({
      city: 'Jeddah',
      hotel_name: '',
      upgrade_hotel_name: undefined,
      nights: 4,
    });
  });

  it('asks for another upgrade hotel when that one became the standard hotel', () => {
    expect(withHotel(withUpgrade(), 0, 'Anwar').cities[0]).toMatchObject({
      hotel_name: 'Anwar',
      upgrade_hotel_name: '',
    });
    expect(withHotel(withUpgrade(), 0, 'Hilton').cities[0].upgrade_hotel_name).toBe('Anwar');
  });
});

describe('adding and removing a city', () => {
  const modes = (data: ReturnType<typeof wizard>) => data.transportModes.map(({ mode }) => mode);
  const threeCities = () =>
    wizard({
      cities: [stay('Medina', 3), stay('Mekka', 3), stay('Jeddah', 2)],
      transportModes: [{ mode: 'bus' }, { mode: 'train' }],
    });

  it('asks the transport to an added city', () => {
    const data = withAddedCity(wizard({}));
    expect(data.cities).toHaveLength(3);
    expect(modes(data)).toEqual(['bus', '']);
  });

  it('asks nothing for the first city', () => {
    const data = withAddedCity(wizard({ cities: [], transportModes: [] }));
    expect(data.cities).toHaveLength(1);
    expect(modes(data)).toEqual([]);
  });

  it.each([
    ['first', 0, ['train']],
    ['middle', 1, ['']],
    ['last', 2, ['bus']],
  ] as const)('keeps the transport in step without the %s city', (_, index, expected) => {
    const data = withoutCity(threeCities(), index);
    expect(data.cities).toHaveLength(2);
    expect(modes(data)).toEqual(expected);
  });
});

describe('the trip type', () => {
  it('has no upgrade hotels on a Hajj trip (card #766)', () => {
    const data = withTripType(withUpgrade(), 'hajj');
    expect(data.trip_type).toBe('hajj');
    expect(data.cities[0].upgrade_hotel_name).toBeUndefined();
  });

  it('keeps them on an Umrah trip', () => {
    expect(withTripType(withUpgrade(), 'umrah').cities[0].upgrade_hotel_name).toBe('Anwar');
  });
});

describe('another way to travel', () => {
  it('starts on its own times and lets the check-in and check-out follow', () => {
    const edited = wizard({
      cities: [
        { ...stay('Medina', 4), check_out_time: '08:00', check_out_time_override: true },
        { ...stay('Mekka', 5), check_in_time: '20:00', check_in_time_override: true },
      ],
    });

    const data = withTransportChoice(edited, 0, 'train');

    expect(data.transportModes).toEqual([{ mode: 'train' }]);
    expect(data.cities[0].check_out_time_override).toBe(false);
    expect(data.cities[1].check_in_time_override).toBe(false);
  });
});
