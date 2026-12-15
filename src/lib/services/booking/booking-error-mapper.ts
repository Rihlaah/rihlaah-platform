import { NextResponse } from 'next/server';

import { apiErrorCode } from '@/lib/helpers/api-error';
import { dutchText } from '@/lib/i18n/dutch-text';

import {
  BookingConflictError,
  BookingNotFoundError,
  BookingRefusalError,
  BookingRpcError,
  BookingTokenError,
  BookingUpstreamError,
  BookingValidationError,
} from './booking-errors';

import type { LocalizedMessage } from './booking-errors';
import type { Translate } from '@/lib/i18n/translate';

const HTTP_BAD_REQUEST = 400;
const HTTP_CONFLICT = 409;

// Card #703: the language of the answers. `translate` reads the whole catalog
// ("bookings.apiErrors.INTERNAL", "public.apiMessages.chooseRoom"); without it
// the answers are Dutch, as before (callers without a request, tests).
export interface BookingErrorTexts {
  translate?: Translate;
}

const dutchCatalog = dutchText();

// Every answer carries a stable `code` next to the `error` text (card #297,
// #449). Classes whose message is written for the pilgrim keep it; classes
// whose message is internal (not found, RPC, config) answer the table text
// and only log the original.
function messageResponse(code: string, message: string, status: number): NextResponse {
  return NextResponse.json({ code, error: message }, { status });
}

function pilgrimMessage(
  error: Error & { localized?: LocalizedMessage },
  translate: Translate | undefined,
): string {
  const { localized } = error;
  return translate && localized ? translate(localized.key, localized.values) : error.message;
}

function codedTranslate(translate: Translate | undefined): Translate | undefined {
  return translate && ((code) => translate(`bookings.apiErrors.${code}`));
}

function mapPilgrimFacingError(error: unknown, translate?: Translate): NextResponse | null {
  if (error instanceof BookingRefusalError) {
    return apiErrorCode(error.code, { extra: error.extra, translate: codedTranslate(translate) });
  }
  if (error instanceof BookingValidationError || error instanceof BookingTokenError) {
    const message = pilgrimMessage(error, translate);
    return messageResponse('VALIDATION_FAILED', message, HTTP_BAD_REQUEST);
  }
  if (error instanceof BookingConflictError) {
    return messageResponse('CONFLICT', pilgrimMessage(error, translate), HTTP_CONFLICT);
  }
  if (error instanceof BookingUpstreamError) {
    return apiErrorCode('PROVIDER_UNAVAILABLE', { message: pilgrimMessage(error, translate) });
  }
  return null;
}

// Card #663: a failed save names the error code, so support can find the cause.
function referenceMessage(error: unknown, translate: Translate = dutchCatalog): string | undefined {
  if (!(error instanceof BookingRpcError) || !error.reference) {
    return undefined;
  }
  return translate('public.apiMessages.saveFailedReference', { reference: error.reference });
}

export type BookingErrorMapper = (
  error: unknown,
  context: string,
  bookingId?: string,
) => NextResponse;

/** The mapper answering in the language of `texts` (Dutch without a translator). */
export function createBookingErrorMapper({
  translate,
}: BookingErrorTexts = {}): BookingErrorMapper {
  return (error, context, bookingId) => {
    const pilgrimFacing = mapPilgrimFacingError(error, translate);
    if (pilgrimFacing) {
      return pilgrimFacing;
    }
    const translateCode = codedTranslate(translate);
    if (error instanceof BookingNotFoundError) {
      return apiErrorCode('BOOKING_NOT_FOUND', {
        error,
        context,
        bookingId,
        translate: translateCode,
      });
    }
    // BookingConfigError, BookingRpcError and anything unknown: internal detail
    // stays in the log, the browser gets the generic sentence (with the code of
    // an RPC error when there is one).
    return apiErrorCode('INTERNAL', {
      error,
      context,
      bookingId,
      message: referenceMessage(error, translate),
      translate: translateCode,
    });
  };
}

export const mapBookingErrorToResponse: BookingErrorMapper = createBookingErrorMapper();
