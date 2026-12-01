import { NextResponse } from 'next/server';

import { apiErrorCode } from '@/lib/helpers/api-error';

import {
  BookingConflictError,
  BookingNotFoundError,
  BookingRefusalError,
  BookingRpcError,
  BookingTokenError,
  BookingUpstreamError,
  BookingValidationError,
} from './booking-errors';

const HTTP_BAD_REQUEST = 400;
const HTTP_CONFLICT = 409;

// Every answer carries a stable `code` next to the Dutch `error` (card #297,
// #449). Classes whose message is written for the pilgrim keep it; classes
// whose message is internal (not found, RPC, config) answer the table text
// and only log the original.
function messageResponse(code: string, message: string, status: number): NextResponse {
  return NextResponse.json({ code, error: message }, { status });
}

function mapPilgrimFacingError(error: unknown): NextResponse | null {
  if (error instanceof BookingRefusalError) {
    return apiErrorCode(error.code, { extra: error.extra });
  }
  if (error instanceof BookingValidationError || error instanceof BookingTokenError) {
    return messageResponse('VALIDATION_FAILED', error.message, HTTP_BAD_REQUEST);
  }
  if (error instanceof BookingConflictError) {
    return messageResponse('CONFLICT', error.message, HTTP_CONFLICT);
  }
  if (error instanceof BookingUpstreamError) {
    return apiErrorCode('PROVIDER_UNAVAILABLE', { message: error.message });
  }
  return null;
}

// Card #663: a failed save names the error code, so support can find the cause.
function referenceMessage(error: unknown): string | undefined {
  if (!(error instanceof BookingRpcError) || !error.reference) {
    return undefined;
  }
  return `De gegevens konden niet worden opgeslagen. Probeer het later opnieuw of neem contact op met uw reisorganisatie en vermeld foutcode ${error.reference}.`;
}

export function mapBookingErrorToResponse(
  error: unknown,
  context: string,
  bookingId?: string,
): NextResponse {
  const pilgrimFacing = mapPilgrimFacingError(error);
  if (pilgrimFacing) {
    return pilgrimFacing;
  }
  if (error instanceof BookingNotFoundError) {
    return apiErrorCode('BOOKING_NOT_FOUND', { error, context, bookingId });
  }
  // BookingConfigError, BookingRpcError and anything unknown: internal detail
  // stays in the log, the browser gets the generic sentence (with the code of
  // an RPC error when there is one).
  return apiErrorCode('INTERNAL', { error, context, bookingId, message: referenceMessage(error) });
}
