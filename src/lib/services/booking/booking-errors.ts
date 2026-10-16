export class BookingValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BookingValidationError';
  }
}

export class BookingNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BookingNotFoundError';
  }
}

export class BookingConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BookingConflictError';
  }
}

export class BookingTokenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BookingTokenError';
  }
}

export class BookingRpcError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BookingRpcError';
  }
}

export class BookingConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BookingConfigError';
  }
}

// A payment provider (Mollie) was temporarily unreachable; the pilgrim can
// retry. Mapped to HTTP 503.
export class BookingUpstreamError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BookingUpstreamError';
  }
}
