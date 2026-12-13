const HTTP_UNPROCESSABLE = 422;
const HTTP_CONFLICT = 409;

/** Refusals of the apply route that are not pricing refusals; answered as `{ code, error }`. */
export const AMENDMENT_APPLY_REFUSALS = {
  PRICE_CHANGED: {
    status: HTTP_CONFLICT,
    message:
      'De prijs van deze wijziging is veranderd. Controleer het overzicht en bevestig opnieuw.',
  },
  AMENDMENT_INVALID: {
    status: HTTP_UNPROCESSABLE,
    message: 'Deze wijziging kan niet worden toegepast. Controleer de gemarkeerde punten.',
  },
  AMOUNTS_MUST_EQUAL_CREDIT: {
    status: HTTP_UNPROCESSABLE,
    message: 'De bedragen van het tegoed kloppen niet met het beschikbare tegoed.',
  },
} as const;

export type AmendmentApplyRefusalCode = keyof typeof AMENDMENT_APPLY_REFUSALS;

export class AmendmentApplyRefusalError extends Error {
  readonly status: number;

  constructor(
    public readonly code: AmendmentApplyRefusalCode,
    public readonly extra: Record<string, unknown> = {},
  ) {
    super(AMENDMENT_APPLY_REFUSALS[code].message);
    this.name = 'AmendmentApplyRefusalError';
    this.status = AMENDMENT_APPLY_REFUSALS[code].status;
  }
}

/** Server configuration (ADMIN_SECRET / Supabase URL) is missing; the route answers 500 CONFIG. */
export class AmendmentConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AmendmentConfigError';
  }
}

/** Creating a login for an added or replacing person failed. Never carries an email. */
export class AmendmentLoginError extends Error {
  constructor() {
    super('Could not create a login for an amendment person');
    this.name = 'AmendmentLoginError';
  }
}

/** The booking-amend edge function could not be reached (network or timeout). */
export class AmendmentBackendUnreachableError extends Error {
  constructor() {
    super('booking-amend unreachable');
    this.name = 'AmendmentBackendUnreachableError';
  }
}
