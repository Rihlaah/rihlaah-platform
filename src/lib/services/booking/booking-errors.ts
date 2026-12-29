import { dutchText } from '@/lib/i18n/dutch-text';

import type { ApiErrorCode } from '@/lib/helpers/api-error';

// Card #703: a refusal text the pilgrim reads can name a catalog key (the whole
// catalog path, "public.apiMessages.chooseRoom") instead of holding a Dutch
// sentence. `message` stays the Dutch text, so logs and tests are unchanged; the
// mapper answers the key in the language of the request.
export interface LocalizedMessage {
  key: string;
  values?: Record<string, string | number>;
}

const dutchCatalog = dutchText();

function messageOf(message: string | LocalizedMessage): string {
  return typeof message === 'string' ? message : dutchCatalog(message.key, message.values);
}

function localizedOf(message: string | LocalizedMessage): LocalizedMessage | undefined {
  return typeof message === 'string' ? undefined : message;
}

export class BookingValidationError extends Error {
  readonly localized?: LocalizedMessage;

  constructor(message: string | LocalizedMessage) {
    super(messageOf(message));
    this.name = 'BookingValidationError';
    this.localized = localizedOf(message);
  }
}

export class BookingNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BookingNotFoundError';
  }
}

export class BookingConflictError extends Error {
  readonly localized?: LocalizedMessage;

  constructor(message: string | LocalizedMessage) {
    super(messageOf(message));
    this.name = 'BookingConflictError';
    this.localized = localizedOf(message);
  }
}

export class BookingTokenError extends Error {
  readonly localized?: LocalizedMessage;

  constructor(message: string | LocalizedMessage) {
    super(messageOf(message));
    this.name = 'BookingTokenError';
    this.localized = localizedOf(message);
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
  readonly localized?: LocalizedMessage;

  constructor(message: string | LocalizedMessage) {
    super(messageOf(message));
    this.name = 'BookingUpstreamError';
    this.localized = localizedOf(message);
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
