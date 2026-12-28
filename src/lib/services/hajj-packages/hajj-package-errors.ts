// Card #765: failures of the package screens that the API turns into a message for the person.

const INSUFFICIENT_PRIVILEGE = '42501';
const FOREIGN_KEY_VIOLATION = '23503';
/** Raised by the database when the linked trip is no Hajj trip of the organisation. */
const TRIP_INVALID = 'PACKAGE_TRIP_INVALID';

/** A database error as the repository reports it: the SQLSTATE and the database's own message. */
export class HajjPackageRepositoryError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'HajjPackageRepositoryError';
    this.code = code;
  }
}

export class HajjPackagePermissionError extends Error {
  constructor() {
    super('No permission to change packages');
    this.name = 'HajjPackagePermissionError';
  }
}

/** Registrations reference the package, so it can only be deactivated. */
export class HajjPackageInUseError extends Error {
  constructor() {
    super('Registrations reference this package');
    this.name = 'HajjPackageInUseError';
  }
}

export class HajjPackageTripError extends Error {
  constructor() {
    super('The linked trip is not a Hajj trip of the organisation');
    this.name = 'HajjPackageTripError';
  }
}

/** What a failed write means; anything unknown is passed on. */
export function packageWriteFailure(error: unknown): unknown {
  if (!(error instanceof HajjPackageRepositoryError)) {
    return error;
  }
  if (error.code === INSUFFICIENT_PRIVILEGE) {
    return new HajjPackagePermissionError();
  }
  return error.message.includes(TRIP_INVALID) ? new HajjPackageTripError() : error;
}

/** Deleting: a foreign key that refuses means registrations still choose this package. */
export function packageDeleteFailure(error: unknown): unknown {
  const inUse = error instanceof HajjPackageRepositoryError && error.code === FOREIGN_KEY_VIOLATION;
  return inUse ? new HajjPackageInUseError() : packageWriteFailure(error);
}
