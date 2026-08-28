export class InternalConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InternalConfigError';
  }
}

export class InternalAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InternalAuthError';
  }
}

export class InternalValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InternalValidationError';
  }
}

export class InternalNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InternalNotFoundError';
  }
}

export class InternalPaymentLinkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InternalPaymentLinkError';
  }
}

export class InternalEmailError extends Error {
  readonly details?: unknown;

  constructor(message: string, details?: unknown) {
    super(message);
    this.name = 'InternalEmailError';
    this.details = details;
  }
}
