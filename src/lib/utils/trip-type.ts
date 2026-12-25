// Card #766: a trip is an Umrah trip or a Hajj trip (`trips.type`). The type is chosen when the trip is
// created and never changes afterwards. A Hajj trip is never bookable.

export const TRIP_TYPES = ['umrah', 'hajj'] as const;

export type TripType = (typeof TRIP_TYPES)[number];

export const UMRAH_TRIP_TYPE = 'umrah' satisfies TripType;
export const HAJJ_TRIP_TYPE = 'hajj' satisfies TripType;

/** The query parameter of the new-trip wizard that preselects the type. */
export const TRIP_TYPE_PARAM = 'type';

export const NEW_HAJJ_TRIP_PATH = `/dashboard/organisator/reizen/nieuw?${TRIP_TYPE_PARAM}=${HAJJ_TRIP_TYPE}`;

export function isHajjTrip(trip: { type?: string | null } | null | undefined): boolean {
  return trip?.type === HAJJ_TRIP_TYPE;
}

/** The type asked for by the wizard URL; anything but Hadj is Umrah, the default. */
export function requestedTripType(value: string | null | undefined): TripType {
  return value === HAJJ_TRIP_TYPE ? HAJJ_TRIP_TYPE : UMRAH_TRIP_TYPE;
}
