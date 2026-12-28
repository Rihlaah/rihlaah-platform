// Zones of a stay and a transfer in the trip forms (card #681).
//
// A stay takes the zone of its city (the server derives it the same way), a
// transfer the zone of the stay on its date. Both pre-select that zone in the
// form and fall back to the device zone like every other trip-time form.

import { resolveDefaultFormZone } from './form-zone';
import { findStayZone } from './stay-zone';
import { isStorableTimeZone } from './storable-time-zone';

import type { StayZoneSource } from './stay-zone';

export interface CityZoneSource {
  name: string;
  time_zone?: string | null;
}

function normalizedName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Zone of the city with this name (case and spacing ignored); null when unknown. */
export function cityTimeZone(
  cities: ReadonlyArray<CityZoneSource>,
  cityName: string | null | undefined,
): string | null {
  const wanted = normalizedName(cityName ?? '');
  if (!wanted) {
    return null;
  }
  const city = cities.find((candidate) => normalizedName(candidate.name) === wanted);
  return isStorableTimeZone(city?.time_zone) ? city.time_zone : null;
}

export interface AccommodationFormZoneInput {
  storedZone: string | null | undefined;
  city: string;
  cities: ReadonlyArray<CityZoneSource>;
  deviceZone: string | null;
}

/** Zone shown in the accommodation form: the stay's own, else its city's, else the device zone. */
export function resolveAccommodationFormZone(input: AccommodationFormZoneInput): string {
  const cityZone = cityTimeZone(input.cities, input.city);
  return resolveDefaultFormZone({
    storedZone: input.storedZone,
    isNewItem: false,
    stay: cityZone ? { zone: cityZone, place: input.city } : null,
    deviceZone: input.deviceZone,
  });
}

export interface TransportFormZoneInput {
  storedZone: string | null | undefined;
  /** Date of the transfer (YYYY-MM-DD). */
  date: string;
  stays: ReadonlyArray<StayZoneSource>;
  deviceZone: string | null;
}

/** Zone shown in the transfer form: its own, else the stay's on that date, else the device zone. */
export function resolveTransportFormZone(input: TransportFormZoneInput): string {
  return resolveDefaultFormZone({
    storedZone: input.storedZone,
    isNewItem: false,
    stay: findStayZone(input.stays, input.date),
    deviceZone: input.deviceZone,
  });
}

/** `{ time_zone }` for a save payload; empty when the zone is unknown or one the server would refuse. */
export function zoneFieldPayload(zone: string | null | undefined): { time_zone?: string } {
  return isStorableTimeZone(zone) ? { time_zone: zone } : {};
}

/** A save payload without an empty zone: the field is only sent when it holds a zone the server would store. */
export function withStorableZone<Item extends object>(
  item: Item & { time_zone?: string | null },
): Omit<Item, 'time_zone'> & { time_zone?: string } {
  const { time_zone: zone, ...rest } = item;
  return { ...rest, ...zoneFieldPayload(zone) };
}
