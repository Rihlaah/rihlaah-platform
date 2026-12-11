// Card #683: failures of the season screens that the API turns into a message for the person.

const HIJRI_YEAR_CONSTRAINT = 'hajj_seasons_organization_hijri_year_key';
const SLUG_CONSTRAINT = 'hajj_seasons_organization_slug_key';
const UNIQUE_VIOLATION = '23505';
const INSUFFICIENT_PRIVILEGE = '42501';

/** A database error as the repository reports it: the SQLSTATE and the database's own message. */
export class HajjSeasonRepositoryError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'HajjSeasonRepositoryError';
    this.code = code;
  }

  isUniqueViolationOf(constraint: string): boolean {
    return this.code === UNIQUE_VIOLATION && this.message.includes(constraint);
  }

  isPrivilegeRefusal(): boolean {
    return this.code === INSUFFICIENT_PRIVILEGE;
  }
}

export type HajjSeasonConflictField = 'hijriYear' | 'label';

/** The season clashes with another season of the organisation; `field` is the input to mark. */
export class HajjSeasonConflictError extends Error {
  readonly field: HajjSeasonConflictField;

  constructor(field: HajjSeasonConflictField, message: string) {
    super(message);
    this.name = 'HajjSeasonConflictError';
    this.field = field;
  }
}

export class HajjSeasonPermissionError extends Error {
  constructor() {
    super('U heeft geen rechten om seizoenen te wijzigen.');
    this.name = 'HajjSeasonPermissionError';
  }
}

export class HajjSeasonStateError extends Error {
  constructor() {
    super('Dit seizoen kan in de huidige status niet worden gewijzigd.');
    this.name = 'HajjSeasonStateError';
  }
}

export function conflictOf(error: HajjSeasonRepositoryError): HajjSeasonConflictError | null {
  if (error.isUniqueViolationOf(HIJRI_YEAR_CONSTRAINT)) {
    return new HajjSeasonConflictError(
      'hijriYear',
      'Deze organisatie heeft al een seizoen voor dit Hijri-jaar.',
    );
  }
  if (error.isUniqueViolationOf(SLUG_CONSTRAINT)) {
    return new HajjSeasonConflictError(
      'label',
      'Er bestaat al een seizoen met deze naam en dit jaar.',
    );
  }
  return null;
}
