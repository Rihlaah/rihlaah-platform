import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';

import {
  BookingConfigError,
  BookingConflictError,
  BookingNotFoundError,
  BookingRpcError,
  BookingTokenError,
  BookingValidationError,
} from './booking-errors';

const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_INTERNAL_SERVER_ERROR = 500;

export function mapBookingErrorToResponse(error: unknown, context: string): NextResponse {
  if (error instanceof BookingValidationError) {
    return NextResponse.json({ error: error.message }, { status: HTTP_BAD_REQUEST });
  }
  if (error instanceof BookingTokenError) {
    return NextResponse.json({ error: error.message }, { status: HTTP_BAD_REQUEST });
  }
  if (error instanceof BookingNotFoundError) {
    return NextResponse.json({ error: error.message }, { status: HTTP_NOT_FOUND });
  }
  if (error instanceof BookingConflictError) {
    return NextResponse.json({ error: error.message }, { status: HTTP_CONFLICT });
  }
  if (error instanceof BookingConfigError) {
    return NextResponse.json({ error: error.message }, { status: HTTP_INTERNAL_SERVER_ERROR });
  }
  if (error instanceof BookingRpcError) {
    return NextResponse.json({ error: error.message }, { status: HTTP_INTERNAL_SERVER_ERROR });
  }
  return apiError(API_ERRORS.INTERNAL, HTTP_INTERNAL_SERVER_ERROR, { error, context });
}
