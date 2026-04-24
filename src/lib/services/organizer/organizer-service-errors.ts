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
