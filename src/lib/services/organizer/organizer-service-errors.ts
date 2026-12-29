export class OrganizerAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OrganizerAuthError';
  }
}

export class OrganizerNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OrganizerNotFoundError';
  }
}

export class OrganizerValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OrganizerValidationError';
  }
}

export class OrganizerForbiddenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OrganizerForbiddenError';
  }
}

export class OrganizerDatabaseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OrganizerDatabaseError';
  }
}

/** Another organiser changed the row after this client loaded it (HTTP 409, code EDIT_CONFLICT). */
export class OrganizerConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OrganizerConflictError';
  }
}
