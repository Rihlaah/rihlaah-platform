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

/** Card #662: another trip of the organisation already uses this name (slug). */
export const TRIP_NAME_ALREADY_EXISTS_MESSAGE =
  'Er bestaat al een reis met deze naam. Kies een andere naam.';
/** Card #662: what the organiser sees when creating a trip fails unexpectedly. */
export const TRIP_CREATE_FAILED_MESSAGE =
  'De reis kon niet worden aangemaakt. Probeer het opnieuw. Blijft het misgaan, neem dan contact op met support.';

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

/** Chaos UC-041/042: a save built on a stale copy of a row is refused (compare-and-set on `updated_at`). */
export const EDIT_CONFLICT_CODE = 'EDIT_CONFLICT';
export const EDIT_CONFLICT_MESSAGE =
  'Dit item is intussen gewijzigd door een ander. Herlaad de pagina om de nieuwste versie te zien.';

/** Thrown when another organiser changed the row after this form loaded it. */
export class EditConflictError extends Error {
  readonly code = EDIT_CONFLICT_CODE;

  constructor() {
    super(EDIT_CONFLICT_MESSAGE);
    this.name = 'EditConflictError';
  }
}

export const TRIP_PILGRIM_BOOKED_CODE = 'TRIP_PILGRIM_BOOKED';

/** Card #636: a booked pilgrim only leaves a trip through a booking change. */
export function tripPilgrimBookedMessage(bookingNumber?: string | null): string {
  const bookingLabel = bookingNumber ? `boeking ${bookingNumber}` : 'een boeking';
  return `Deze pelgrim hoort bij ${bookingLabel} — wijzig de boeking`;
}

/** Thrown when a pilgrim that belongs to a booking is removed from a trip directly. */
export class TripPilgrimBookedError extends Error {
  readonly code = TRIP_PILGRIM_BOOKED_CODE;

  constructor(bookingNumber?: string | null) {
    super(tripPilgrimBookedMessage(bookingNumber));
    this.name = 'TripPilgrimBookedError';
  }
}
