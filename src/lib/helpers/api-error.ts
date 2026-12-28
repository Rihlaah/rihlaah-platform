import { NextResponse } from 'next/server';

import { dutchText } from '@/lib/i18n/dutch-text';
import { noteRouteError } from '@/lib/observability/failed-requests/failure-slot';

import type { Translate } from '@/lib/i18n/translate';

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
  noteRouteError(options.error);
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

// Card #703: the Dutch sentence of a code is read from the nl catalog
// (bookings.apiErrors). A route answers it in the language of the request by
// passing a translator for that namespace to apiErrorCode.
const dutchApiError = dutchText('bookings.apiErrors');

const HTTP_BAD_REQUEST = 400;
const HTTP_FORBIDDEN = 403;
const HTTP_UNAUTHORIZED = 401;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_INTERNAL_SERVER_ERROR = 500;
const HTTP_SERVICE_UNAVAILABLE = 503;

export const API_ERROR_CODES = {
  INVALID_CURRENCY: { status: HTTP_BAD_REQUEST, message: dutchApiError('INVALID_CURRENCY') },
  PILGRIMS_REQUIRED: { status: HTTP_BAD_REQUEST, message: dutchApiError('PILGRIMS_REQUIRED') },
  VALIDATION_FAILED: {
    status: HTTP_BAD_REQUEST,
    message: dutchApiError('VALIDATION_FAILED'),
  },
  TRIP_NOT_BOOKABLE: {
    status: HTTP_CONFLICT,
    message: dutchApiError('TRIP_NOT_BOOKABLE'),
  },
  TRIP_SOLD_OUT: { status: HTTP_CONFLICT, message: dutchApiError('TRIP_SOLD_OUT') },
  ROOM_NOT_BOOKABLE: { status: HTTP_CONFLICT, message: dutchApiError('ROOM_NOT_BOOKABLE') },
  PAYMENT_METHOD_UNAVAILABLE: {
    status: HTTP_CONFLICT,
    message: dutchApiError('PAYMENT_METHOD_UNAVAILABLE'),
  },
  PAYMENT_PROVIDER_NOT_CONNECTED: {
    status: HTTP_CONFLICT,
    message: dutchApiError('PAYMENT_PROVIDER_NOT_CONNECTED'),
  },
  DISCOUNT_INVALID: { status: HTTP_CONFLICT, message: dutchApiError('DISCOUNT_INVALID') },
  DISCOUNT_EXPIRED: { status: HTTP_CONFLICT, message: dutchApiError('DISCOUNT_EXPIRED') },
  DISCOUNT_EXHAUSTED: {
    status: HTTP_CONFLICT,
    message: dutchApiError('DISCOUNT_EXHAUSTED'),
  },
  PRICE_CHANGED: {
    status: HTTP_CONFLICT,
    message: dutchApiError('PRICE_CHANGED'),
  },
  RATE_LIMITED: {
    status: HTTP_TOO_MANY_REQUESTS,
    message: dutchApiError('RATE_LIMITED'),
  },
  BOOKING_NOT_FOUND: {
    status: HTTP_NOT_FOUND,
    message: dutchApiError('BOOKING_NOT_FOUND'),
  },
  BOOKING_VERSION_CONFLICT: {
    status: HTTP_CONFLICT,
    message: dutchApiError('BOOKING_VERSION_CONFLICT'),
  },
  BOOKING_NOT_PENDING: {
    status: HTTP_CONFLICT,
    message: dutchApiError('BOOKING_NOT_PENDING'),
  },
  BOOKING_CANCELLED: { status: HTTP_CONFLICT, message: dutchApiError('BOOKING_CANCELLED') },
  PAYMENT_ALREADY_COMPLETED: {
    status: HTTP_CONFLICT,
    message: dutchApiError('PAYMENT_ALREADY_COMPLETED'),
  },
  AMOUNT_EXCEEDS_OPEN: {
    status: HTTP_BAD_REQUEST,
    message: dutchApiError('AMOUNT_EXCEEDS_OPEN'),
  },
  NOTHING_OPEN: {
    status: HTTP_CONFLICT,
    message: dutchApiError('NOTHING_OPEN'),
  },
  BOOKING_ALREADY_CANCELLED: {
    status: HTTP_CONFLICT,
    message: dutchApiError('BOOKING_ALREADY_CANCELLED'),
  },
  CANCELLATION_IN_PROGRESS: {
    status: HTTP_CONFLICT,
    message: dutchApiError('CANCELLATION_IN_PROGRESS'),
  },
  REFUND_EXCEEDS_PAID: {
    status: HTTP_BAD_REQUEST,
    message: dutchApiError('REFUND_EXCEEDS_PAID'),
  },
  TRIP_ARCHIVED: {
    status: HTTP_CONFLICT,
    message: dutchApiError('TRIP_ARCHIVED'),
  },
  FORBIDDEN: { status: HTTP_FORBIDDEN, message: dutchApiError('FORBIDDEN') },
  SESSION_EXPIRED: {
    status: HTTP_UNAUTHORIZED,
    message: dutchApiError('SESSION_EXPIRED'),
  },
  ROOM_FULL: { status: HTTP_CONFLICT, message: dutchApiError('ROOM_FULL') },
  PROVIDER_UNAVAILABLE: {
    status: HTTP_SERVICE_UNAVAILABLE,
    message: dutchApiError('PROVIDER_UNAVAILABLE'),
  },
  QUANTITY_SUM_MISMATCH: {
    status: HTTP_BAD_REQUEST,
    message: dutchApiError('QUANTITY_SUM_MISMATCH'),
  },
  BOOKING_EXTRAS_UNASSIGNED: {
    status: HTTP_CONFLICT,
    message: dutchApiError('BOOKING_EXTRAS_UNASSIGNED'),
  },
  PASSPORT_PHOTO_MISSING: {
    status: HTTP_BAD_REQUEST,
    message: dutchApiError('PASSPORT_PHOTO_MISSING'),
  },
  SPOKEN_LANGUAGE_REQUIRED: {
    status: HTTP_BAD_REQUEST,
    message: dutchApiError('SPOKEN_LANGUAGE_REQUIRED'),
  },
  SPOKEN_LANGUAGE_INVALID: {
    status: HTTP_BAD_REQUEST,
    message: dutchApiError('SPOKEN_LANGUAGE_INVALID'),
  },
  SPOKEN_LANGUAGE_NOT_OFFERED: {
    status: HTTP_BAD_REQUEST,
    message: dutchApiError('SPOKEN_LANGUAGE_NOT_OFFERED'),
  },
  COMPLETION_TOKEN_INVALID: {
    status: HTTP_BAD_REQUEST,
    message: dutchApiError('COMPLETION_TOKEN_INVALID'),
  },
  EXTRAS_ASSIGNMENT_FORBIDDEN: {
    status: HTTP_FORBIDDEN,
    message: dutchApiError('EXTRAS_ASSIGNMENT_FORBIDDEN'),
  },
  EXTRAS_ASSIGNMENT_LOCKED: {
    status: HTTP_CONFLICT,
    message: dutchApiError('EXTRAS_ASSIGNMENT_LOCKED'),
  },
  EXTRA_NOT_IN_BOOKING: {
    status: HTTP_BAD_REQUEST,
    message: dutchApiError('EXTRA_NOT_IN_BOOKING'),
  },
  INVALID_ASSIGNMENTS: {
    status: HTTP_BAD_REQUEST,
    message: dutchApiError('INVALID_ASSIGNMENTS'),
  },
  INVALID_QUANTITY: {
    status: HTTP_BAD_REQUEST,
    message: dutchApiError('INVALID_QUANTITY'),
  },
  DUPLICATE_PILGRIM: {
    status: HTTP_BAD_REQUEST,
    message: dutchApiError('DUPLICATE_PILGRIM'),
  },
  PILGRIM_NOT_IN_BOOKING: {
    status: HTTP_BAD_REQUEST,
    message: dutchApiError('PILGRIM_NOT_IN_BOOKING'),
  },
  EXTRA_MAX_PER_PERSON: {
    status: HTTP_BAD_REQUEST,
    message: dutchApiError('EXTRA_MAX_PER_PERSON'),
  },
  EXTRA_NOT_AVAILABLE: {
    status: HTTP_BAD_REQUEST,
    message: dutchApiError('EXTRA_NOT_AVAILABLE'),
  },
  EXTRA_LINE_MISMATCH: {
    status: HTTP_BAD_REQUEST,
    message: dutchApiError('EXTRA_LINE_MISMATCH'),
  },
  HOTEL_UPGRADE_NEEDS_BED: {
    status: HTTP_BAD_REQUEST,
    message: dutchApiError('HOTEL_UPGRADE_NEEDS_BED'),
  },
  EXTRA_QUANTITY_EXCEEDED: {
    status: HTTP_BAD_REQUEST,
    message: dutchApiError('EXTRA_QUANTITY_EXCEEDED'),
  },
  EXTRA_UPGRADE_HOTEL_REQUIRED: {
    status: HTTP_BAD_REQUEST,
    message: dutchApiError('EXTRA_UPGRADE_HOTEL_REQUIRED'),
  },
  HOTEL_UPGRADE_WHOLE_BOOKING: {
    status: HTTP_BAD_REQUEST,
    message: dutchApiError('HOTEL_UPGRADE_WHOLE_BOOKING'),
  },
  INTERNAL: {
    status: HTTP_INTERNAL_SERVER_ERROR,
    message: dutchApiError('INTERNAL'),
  },
} as const satisfies Record<string, CodedApiError>;

export type ApiErrorCode = keyof typeof API_ERROR_CODES;

export function isApiErrorCode(value: unknown): value is ApiErrorCode {
  return typeof value === 'string' && Object.hasOwn(API_ERROR_CODES, value);
}

export interface CodedErrorOptions extends ApiErrorOptions {
  // Overrides the table sentence (e.g. a sentence with a number filled in).
  message?: string;
  // Translator for namespace bookings.apiErrors: the table sentence in the request language.
  translate?: Translate;
  extra?: Record<string, unknown>;
  headers?: Record<string, string>;
}

export function apiErrorCode(code: ApiErrorCode, options: CodedErrorOptions = {}): NextResponse {
  const entry = API_ERROR_CODES[code];
  logUnderlyingError(entry.status, options);
  return NextResponse.json(
    {
      ...options.extra,
      code,
      error: options.message ?? options.translate?.(code) ?? entry.message,
    },
    { status: entry.status, headers: options.headers },
  );
}
