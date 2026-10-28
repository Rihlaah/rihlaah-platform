import { NextResponse } from 'next/server';

interface ApiErrorOptions {
  error?: unknown;
  context?: string;
  bookingId?: string;
}

function describeThrowable(error: unknown): { name: string; message: string } {
  if (error instanceof Error) {
    return { name: error.name, message: error.message };
  }
  return { name: typeof error, message: String(error) };
}

// Server-side only: the underlying exception is logged for the runtime logs
// but never reaches the response body.
function logUnderlyingError(status: number, options: ApiErrorOptions): void {
  if (options.error === undefined) {
    return;
  }
  console.error('[api-error]', {
    status,
    context: options.context,
    bookingId: options.bookingId,
    ...describeThrowable(options.error),
  });
}

export function apiError(
  userMessage: string,
  status: number,
  options?: ApiErrorOptions,
): NextResponse {
  if (options) {
    logUnderlyingError(status, options);
  }
  return NextResponse.json({ error: userMessage }, { status });
}

export const API_ERRORS = {
  UNAUTHORIZED: 'Unauthorized',
  NOT_FOUND: 'Resource not found',
  VALIDATION: 'Invalid request data',
  INTERNAL: 'Internal server error',
  RATE_LIMITED: 'Too many requests, please try again later',
  CONFIG: 'Server configuration error',
} as const;

// Card #297 (#449): stable refusal codes with the Dutch sentence the browser
// shows. Public booking routes answer `{ code, error }`; backend codes in
// this table are passed through unchanged, anything else falls back to the
// generic INTERNAL entry. Copy: DECISIONS §B.
interface CodedApiError {
  status: number;
  message: string;
}

const HTTP_BAD_REQUEST = 400;
const HTTP_FORBIDDEN = 403;
const HTTP_UNAUTHORIZED = 401;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_INTERNAL_SERVER_ERROR = 500;
const HTTP_SERVICE_UNAVAILABLE = 503;

export const API_ERROR_CODES = {
  INVALID_CURRENCY: { status: HTTP_BAD_REQUEST, message: 'Ongeldige valuta.' },
  PILGRIMS_REQUIRED: { status: HTTP_BAD_REQUEST, message: 'Vul minimaal één reiziger in.' },
  VALIDATION_FAILED: {
    status: HTTP_BAD_REQUEST,
    message: 'De ingevulde gegevens zijn niet geldig. Controleer het formulier.',
  },
  TRIP_NOT_BOOKABLE: {
    status: HTTP_CONFLICT,
    message: 'Deze reis is op dit moment niet boekbaar.',
  },
  TRIP_SOLD_OUT: { status: HTTP_CONFLICT, message: 'Deze reis is uitverkocht.' },
  ROOM_NOT_BOOKABLE: { status: HTTP_CONFLICT, message: 'Dit kamertype is niet meer beschikbaar.' },
  PAYMENT_METHOD_UNAVAILABLE: {
    status: HTTP_CONFLICT,
    message: 'Deze betaalmethode is niet beschikbaar voor deze reis.',
  },
  PAYMENT_PROVIDER_NOT_CONNECTED: {
    status: HTTP_CONFLICT,
    message:
      'Online betalen is op dit moment niet mogelijk. Neem contact op met de reisorganisatie.',
  },
  DISCOUNT_INVALID: { status: HTTP_CONFLICT, message: 'Deze kortingscode is niet geldig.' },
  DISCOUNT_EXPIRED: { status: HTTP_CONFLICT, message: 'Deze kortingscode is verlopen.' },
  DISCOUNT_EXHAUSTED: {
    status: HTTP_CONFLICT,
    message: 'Deze kortingscode is niet meer beschikbaar.',
  },
  PRICE_CHANGED: {
    status: HTTP_CONFLICT,
    message: 'De prijs van deze reis is gewijzigd. Controleer uw boeking en bevestig opnieuw.',
  },
  RATE_LIMITED: {
    status: HTTP_TOO_MANY_REQUESTS,
    message: 'Te veel verzoeken. Probeer het later opnieuw.',
  },
  BOOKING_NOT_FOUND: {
    status: HTTP_NOT_FOUND,
    message:
      'Boeking niet gevonden. Probeer het opnieuw of neem contact op met de reisorganisatie.',
  },
  BOOKING_NOT_PENDING: {
    status: HTTP_CONFLICT,
    message: 'Deze boeking kan niet meer betaald worden.',
  },
  BOOKING_CANCELLED: { status: HTTP_CONFLICT, message: 'Deze boeking is geannuleerd.' },
  PAYMENT_ALREADY_COMPLETED: { status: HTTP_CONFLICT, message: 'Deze betaling is al voldaan.' },
  AMOUNT_EXCEEDS_OPEN: {
    status: HTTP_BAD_REQUEST,
    message: 'Bedrag is hoger dan het openstaande saldo.',
  },
  NOTHING_OPEN: {
    status: HTTP_CONFLICT,
    message: 'Er staat geen bedrag open voor deze boeking.',
  },
  BOOKING_ALREADY_CANCELLED: { status: HTTP_CONFLICT, message: 'Boeking is al geannuleerd.' },
  CANCELLATION_IN_PROGRESS: {
    status: HTTP_CONFLICT,
    message: 'Deze boeking wordt al geannuleerd.',
  },
  REFUND_EXCEEDS_PAID: {
    status: HTTP_BAD_REQUEST,
    message: 'Het terug te betalen bedrag is hoger dan het betaalde bedrag.',
  },
  TRIP_ARCHIVED: {
    status: HTTP_CONFLICT,
    message: 'Deze reis is gearchiveerd en kan niet meer worden gewijzigd.',
  },
  FORBIDDEN: { status: HTTP_FORBIDDEN, message: 'Geen toegang.' },
  SESSION_EXPIRED: {
    status: HTTP_UNAUTHORIZED,
    message: 'Je sessie is verlopen. Log opnieuw in om verder te gaan.',
  },
  ROOM_FULL: { status: HTTP_CONFLICT, message: 'Deze kamer is vol.' },
  PROVIDER_UNAVAILABLE: {
    status: HTTP_SERVICE_UNAVAILABLE,
    message: 'Betaalprovider tijdelijk niet bereikbaar, probeer het opnieuw.',
  },
  INTERNAL: {
    status: HTTP_INTERNAL_SERVER_ERROR,
    message: 'Er is een fout opgetreden. Probeer het later opnieuw.',
  },
} as const satisfies Record<string, CodedApiError>;

export type ApiErrorCode = keyof typeof API_ERROR_CODES;

export function isApiErrorCode(value: unknown): value is ApiErrorCode {
  return typeof value === 'string' && Object.hasOwn(API_ERROR_CODES, value);
}

interface CodedErrorOptions extends ApiErrorOptions {
  // Overrides the table sentence (e.g. a sentence with a number filled in).
  message?: string;
  extra?: Record<string, unknown>;
  headers?: Record<string, string>;
}

export function apiErrorCode(code: ApiErrorCode, options: CodedErrorOptions = {}): NextResponse {
  const entry = API_ERROR_CODES[code];
  logUnderlyingError(entry.status, options);
  return NextResponse.json(
    { ...options.extra, code, error: options.message ?? entry.message },
    { status: entry.status, headers: options.headers },
  );
}
