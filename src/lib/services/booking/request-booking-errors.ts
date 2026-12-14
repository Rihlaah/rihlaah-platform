import 'server-only';

import { type ApiErrorCode, apiErrorCode, type CodedErrorOptions } from '@/lib/helpers/api-error';
import { rateLimitedResponse } from '@/lib/helpers/shared-rate-limit';
import { dutchText } from '@/lib/i18n/dutch-text';
import { getRequestTranslator } from '@/lib/i18n/server/translator';

import { type BookingErrorMapper, createBookingErrorMapper } from './booking-error-mapper';

import type { Translate } from '@/lib/i18n/translate';
import type { NextResponse } from 'next/server';

// Card #703: the public booking routes answer their refusals in the language of
// the request: a custom template page is Dutch (the proxy forces it), a default
// page follows the visitor. A language lookup that fails never turns a refusal
// into a crash: the answer is Dutch, as it was before the card.

export interface RequestBookingErrors {
  /** The whole catalog in the language of the request, for routes with their own codes. */
  translate: Translate;
  /** Maps a thrown booking error to its answer. */
  mapError: BookingErrorMapper;
  /** Answers a table code with its sentence. */
  codeResponse: (
    code: ApiErrorCode,
    options?: Omit<CodedErrorOptions, 'translate'>,
  ) => NextResponse;
  /** Answers 429 with the retry time. */
  rateLimited: (retryAfterSeconds: number) => NextResponse;
}

async function translatorOfRequest(): Promise<Translate | undefined> {
  try {
    return await getRequestTranslator();
  } catch (error) {
    console.error('[booking] could not resolve the request language, answering Dutch', {
      reason: error instanceof Error ? error.message : String(error),
    });
    return undefined;
  }
}

export async function getRequestBookingErrors(): Promise<RequestBookingErrors> {
  const translate = await translatorOfRequest();
  return {
    translate: translate ?? dutchText(),
    mapError: createBookingErrorMapper({ translate }),
    codeResponse: (code, options) =>
      apiErrorCode(code, {
        ...options,
        translate: translate && ((key) => translate(`bookings.apiErrors.${key}`)),
      }),
    rateLimited: (retryAfterSeconds) => rateLimitedResponse(retryAfterSeconds, translate),
  };
}
