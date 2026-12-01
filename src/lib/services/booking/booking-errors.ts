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

// `reference` is a stable error code (marker or SQLSTATE) that is safe to show
// to the pilgrim; the message is internal and only logged.
export class BookingRpcError extends Error {
  readonly reference?: string;

  constructor(message: string, reference?: string) {
    super(message);
    this.name = 'BookingRpcError';
    this.reference = reference;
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
