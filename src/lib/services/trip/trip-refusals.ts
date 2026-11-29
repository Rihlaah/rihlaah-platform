/**
 * Stable codes + Dutch copy for refused trip writes (DECISIONS §B).
 * Every refusal answers `{ code, error }`; never provider/DB text.
 */

export const TRIP_ARCHIVED_CODE = 'TRIP_ARCHIVED';
export const TRIP_ARCHIVED_MESSAGE = 'Deze reis is gearchiveerd en kan niet meer worden gewijzigd.';
export const TRIP_HAS_BOOKINGS_CODE = 'TRIP_HAS_BOOKINGS';
/** Card #562: a trip that would be archived on creation is refused. */
export const TRIP_END_DATE_IN_PAST_MESSAGE =
  'De einddatum ligt in het verleden. Kies een einddatum vanaf vandaag.';
/** Card #604: the chosen guide is not a guide of the trip's organisation. */
export const TRIP_GUIDE_NOT_FOUND_MESSAGE =
  'De gekozen begeleider bestaat niet in deze organisatie. Kies een andere begeleider of laat het veld leeg.';

export interface TripRefusal {
  code: string;
  error: string;
}

export function tripHasBookingsMessage(bookingCount: number): string {
  const bookingLabel = bookingCount === 1 ? '1 boeking' : `${bookingCount} boekingen`;
  return `Deze reis heeft ${bookingLabel} en kan daarom niet worden verwijderd. Een reis kan alleen worden verwijderd als er geen boekingen aan gekoppeld zijn, ook geannuleerde boekingen tellen mee, omdat boekingen en facturen bewaard moeten blijven.`;
}

export const TRIP_ARCHIVED_REFUSAL: TripRefusal = {
  code: TRIP_ARCHIVED_CODE,
  error: TRIP_ARCHIVED_MESSAGE,
};

export function tripHasBookingsRefusal(bookingCount: number): TripRefusal {
  return { code: TRIP_HAS_BOOKINGS_CODE, error: tripHasBookingsMessage(bookingCount) };
}

/** Thrown by trip writes on an archived trip; `message` is the Dutch copy. */
export class TripArchivedError extends Error {
  readonly code = TRIP_ARCHIVED_CODE;

  constructor() {
    super(TRIP_ARCHIVED_MESSAGE);
    this.name = 'TripArchivedError';
  }
}
