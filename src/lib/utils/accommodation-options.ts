import type { Accommodation, City } from '@/lib/types';

export interface SelectOption {
  value: string;
  label: string;
}

interface HotelOptionsParams {
  accommodations: Accommodation[];
  cities: City[];
  cityName: string;
  currentHotelName?: string | null;
}

function sortOptionsAlphabetically(options: SelectOption[]): SelectOption[] {
  return [...options].sort((left, right) => left.label.localeCompare(right.label, 'nl'));
}

function withCurrentValue(
  options: SelectOption[],
  currentValue: string | null | undefined,
): SelectOption[] {
  const trimmedCurrent = currentValue?.trim();
  if (!trimmedCurrent) {
    return options;
  }

  const alreadyPresent = options.some((option) => option.value === trimmedCurrent);
  if (alreadyPresent) {
    return options;
  }

  return [...options, { value: trimmedCurrent, label: trimmedCurrent }];
}

/** Finds the id of the city matching `cityName` (trim + case-insensitive). */
export function findCityIdByName(cities: City[], cityName: string): string | null {
  const normalized = cityName.trim().toLowerCase();
  const match = cities.find((city) => city.name.trim().toLowerCase() === normalized);
  return match ? match.id : null;
}

/**
 * City select options: every active city, plus the currently stored city
 * name if it isn't already among them (keeps an inactive/renamed city
 * visible on trips already using it). Sorted a→z.
 */
export function cityOptions(
  cities: City[],
  currentCityName: string | null | undefined,
): SelectOption[] {
  const options = cities.map((city) => ({ value: city.name, label: city.name }));
  return sortOptionsAlphabetically(withCurrentValue(options, currentCityName));
}

/**
 * Hotel select options: active accommodations belonging to `cityName`, plus
 * the currently stored hotel name if it isn't already among them. Sorted
 * a→z.
 */
export function hotelOptions(params: HotelOptionsParams): SelectOption[] {
  const { accommodations, cities, cityName, currentHotelName } = params;
  const cityId = findCityIdByName(cities, cityName);
  const matches = cityId
    ? accommodations.filter((accommodation) => accommodation.city_id === cityId)
    : [];
  const options = matches.map((accommodation) => ({
    value: accommodation.name,
    label: accommodation.name,
  }));

  return sortOptionsAlphabetically(withCurrentValue(options, currentHotelName));
}
