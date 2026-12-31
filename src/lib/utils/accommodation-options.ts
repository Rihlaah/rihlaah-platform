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

interface CurrentChoice {
  id: string;
  label: string;
}

/** Keeps what is chosen now in the list, also when the catalogue no longer offers it. */
function withCurrentChoice(options: SelectOption[], current?: CurrentChoice): SelectOption[] {
  const sorted = sortOptionsAlphabetically(options);
  if (!current?.id || sorted.some((option) => option.value === current.id)) {
    return sorted;
  }
  return [...sorted, { value: current.id, label: current.label }];
}

/** City select options keyed on the id, for screens that filter hotels by city. */
export function cityIdOptions(cities: City[], current?: CurrentChoice): SelectOption[] {
  const options = cities.map((city) => ({ value: city.id, label: city.name }));
  return withCurrentChoice(options, current);
}

interface HotelIdOptionsParams {
  accommodations: Accommodation[];
  cityId: string;
  /** The hotel the stay holds now. */
  current?: CurrentChoice;
}

/** Hotel select options of one city, keyed on the id, for screens that store the hotel itself. */
export function hotelIdOptions(params: HotelIdOptionsParams): SelectOption[] {
  const { accommodations, cityId, current } = params;
  const options = accommodations
    .filter((accommodation) => accommodation.city_id === cityId)
    .map((accommodation) => ({ value: accommodation.id, label: accommodation.name }));
  return withCurrentChoice(options, current);
}

interface StayPlace {
  city: string | null | undefined;
  hotel_name: string | null | undefined;
}

interface AccommodationLinkParams {
  accommodations: Accommodation[];
  cities: City[];
  /** The stay as the form holds it now. */
  current: StayPlace;
  /** The stay as stored; absent for a new stay. */
  stored?: StayPlace;
}

function nameKey(value: string | null | undefined): string {
  return (value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function isSamePlace(left: StayPlace, right: StayPlace): boolean {
  return (
    nameKey(left.city) === nameKey(right.city) &&
    nameKey(left.hotel_name) === nameKey(right.hotel_name)
  );
}

function findHotelId(params: AccommodationLinkParams): string | null {
  const { accommodations, cities, current } = params;
  const cityId = findCityIdByName(cities, nameKey(current.city));
  const hotelKey = nameKey(current.hotel_name);
  if (!cityId || !hotelKey) {
    return null;
  }
  const match = accommodations.find(
    (accommodation) => accommodation.city_id === cityId && nameKey(accommodation.name) === hotelKey,
  );
  return match ? match.id : null;
}

/**
 * Card #787: the `accommodation_id` to save with a stay, so the stay keeps its hotel (and the
 * hotel's image) when the hotel is renamed in the admin dashboard.
 * - a hotel picked from the list of its city: its id;
 * - a hotel that is not in the list (free text): null, so the stay is not linked;
 * - a stay whose city and hotel did not change and whose hotel is no longer listed (for example
 *   deactivated): nothing, so the stored link stays.
 */
export function accommodationLinkPayload(params: AccommodationLinkParams): {
  accommodation_id?: string | null;
} {
  const hotelId = findHotelId(params);
  if (hotelId) {
    return { accommodation_id: hotelId };
  }
  const { stored, current } = params;
  return stored && isSamePlace(stored, current) ? {} : { accommodation_id: null };
}

interface StayImageParams {
  accommodations: Accommodation[];
  cities: City[];
  stay: StayPlace & { accommodation_id?: string | null };
}

/**
 * Card #787: the master hotel's image for a trip stay. A linked stay uses its hotel; an unlinked
 * stay finds the hotel by city and name. Null (= the standard image) when there is no hotel or the
 * hotel has no image.
 */
export function stayHotelImageUrl(params: StayImageParams): string | null {
  const { accommodations, cities, stay } = params;
  const linked = stay.accommodation_id
    ? accommodations.find((accommodation) => accommodation.id === stay.accommodation_id)
    : undefined;
  const hotelId = linked ? linked.id : findHotelId({ accommodations, cities, current: stay });
  const hotel = accommodations.find((accommodation) => accommodation.id === hotelId);
  return hotel?.image_url?.trim() || null;
}
