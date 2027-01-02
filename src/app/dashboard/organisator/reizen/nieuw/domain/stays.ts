// Edits of the cities and hotels of a new trip (cards #801, #853).

import { HAJJ_TRIP_TYPE } from '@/lib/utils/trip-type';

import { emptyStay } from './wizard-data';

import type { CityStay, TransportMode, TripCreationData } from './wizard-data';
import type { TripType } from '@/lib/utils/trip-type';

export function withStayPatch(
  data: TripCreationData,
  index: number,
  patch: Partial<CityStay>,
): TripCreationData {
  return {
    ...data,
    cities: data.cities.map((stay, position) =>
      position === index ? { ...stay, ...patch } : stay,
    ),
  };
}

/** Hotels belong to a city, so another city starts without them. */
export function withCity(data: TripCreationData, index: number, city: string): TripCreationData {
  return withStayPatch(data, index, { city, hotel_name: '', upgrade_hotel_name: undefined });
}

/** The upgrade hotel has to be another hotel. */
export function withHotel(data: TripCreationData, index: number, hotel: string): TripCreationData {
  const isUpgrade = Boolean(hotel) && data.cities[index].upgrade_hotel_name === hotel;
  return withStayPatch(data, index, {
    hotel_name: hotel,
    ...(isUpgrade ? { upgrade_hotel_name: '' } : {}),
  });
}

export function withAddedCity(data: TripCreationData): TripCreationData {
  const isFirst = data.cities.length === 0;
  return {
    ...data,
    cities: [...data.cities, emptyStay()],
    transportModes: isFirst ? data.transportModes : [...data.transportModes, { mode: '' }],
  };
}

/** The neighbours of a removed city become neighbours, so that transport is asked again. */
export function withoutCity(data: TripCreationData, index: number): TripCreationData {
  const isLast = index === data.cities.length - 1;
  const before = data.transportModes.slice(0, Math.max(index - 1, 0));
  const after = data.transportModes.slice(index + 1);
  const bridge: TransportMode[] = index > 0 && !isLast ? [{ mode: '' }] : [];
  return {
    ...data,
    cities: data.cities.filter((_, position) => position !== index),
    transportModes: [...before, ...bridge, ...after],
  };
}

/** Card #766: a Hajj trip has no upgrade hotels. */
export function withTripType(data: TripCreationData, type: TripType): TripCreationData {
  const cities =
    type === HAJJ_TRIP_TYPE
      ? data.cities.map((stay) => ({ ...stay, upgrade_hotel_name: undefined }))
      : data.cities;
  return { ...data, trip_type: type, cities };
}
