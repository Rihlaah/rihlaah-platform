const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const DEPARTED_OR_ARCHIVED = 'De reis is vertrokken; boekingen kunnen niet meer gewijzigd worden.';

/** Refusals before pricing; the wizard shows the Dutch text (`{ code, error }`). */
export const AMENDMENT_REFUSALS = {
  BOOKING_NOT_FOUND: { status: HTTP_NOT_FOUND, message: 'Boeking niet gevonden.' },
  BOOKING_CANCELLED: { status: HTTP_CONFLICT, message: 'Deze boeking is geannuleerd.' },
  TRIP_DEPARTED: { status: HTTP_CONFLICT, message: DEPARTED_OR_ARCHIVED },
  TRIP_ARCHIVED: { status: HTTP_CONFLICT, message: DEPARTED_OR_ARCHIVED },
  TRIP_OTHER_ORGANIZATION: {
    status: HTTP_NOT_FOUND,
    message: 'De gekozen reis hoort niet bij deze organisatie.',
  },
  TARGET_TRIP_DEPARTED: {
    status: HTTP_CONFLICT,
    message: 'De gekozen reis is al vertrokken.',
  },
  TARGET_TRIP_ARCHIVED: {
    status: HTTP_CONFLICT,
    message: 'De gekozen reis is gearchiveerd.',
  },
  VERSION_MISMATCH: {
    status: HTTP_CONFLICT,
    message: 'De boeking is intussen gewijzigd. Laad de pagina opnieuw.',
  },
} as const;

export type AmendmentRefusalCode = keyof typeof AMENDMENT_REFUSALS;

export class AmendmentRefusalError extends Error {
  readonly status: number;

  constructor(public readonly code: AmendmentRefusalCode) {
    super(AMENDMENT_REFUSALS[code].message);
    this.name = 'AmendmentRefusalError';
    this.status = AMENDMENT_REFUSALS[code].status;
  }
}

/** A database read failed; the route answers a generic 500. */
export class AmendmentDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AmendmentDataError';
  }
}
