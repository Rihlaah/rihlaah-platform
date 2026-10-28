import type { ApiErrorCode } from '@/lib/helpers/api-error';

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

// Card #297 (#449): a refusal the pilgrim can act on, carrying a stable code
// from API_ERROR_CODES. The mapper answers `{ code, error, ...extra }` with
// the code's status; `extra` carries data such as `new_total_cents`.
export class BookingRefusalError extends Error {
  readonly code: ApiErrorCode;
  readonly extra: Record<string, unknown>;

  constructor(code: ApiErrorCode, extra: Record<string, unknown> = {}) {
    super(code);
    this.name = 'BookingRefusalError';
    this.code = code;
    this.extra = extra;
  }
}
