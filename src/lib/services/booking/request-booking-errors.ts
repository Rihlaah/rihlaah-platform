import 'server-only';

import { type ApiErrorCode, apiErrorCode, type CodedErrorOptions } from '@/lib/helpers/api-error';
import { rateLimitedResponse } from '@/lib/helpers/shared-rate-limit';
import { dutchText } from '@/lib/i18n/dutch-text';
import { resolveRequestAppLocale } from '@/lib/i18n/server/request-app-locale';
import { translatorFor } from '@/lib/i18n/server/translator';

import { type BookingErrorMapper, createBookingErrorMapper } from './booking-error-mapper';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';
import type { NextResponse } from 'next/server';

// Card #703: the public booking routes answer their refusals in the language of
// the request: a custom template page is Dutch (the proxy forces it), a default
// page follows the visitor. A language lookup that fails never turns a refusal
// into a crash: the answer is Dutch, as it was before the card.

export interface RequestBookingErrors {
  /** The language of the request; Dutch when it cannot be resolved. */
  locale: EnabledLocale;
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

interface RequestLanguage {
  locale: EnabledLocale;
  translate: Translate | undefined;
}

async function languageOfRequest(): Promise<RequestLanguage> {
  try {
    const locale = await resolveRequestAppLocale();
    return { locale, translate: await translatorFor(locale) };
  } catch (error) {
    console.error('[booking] could not resolve the request language, answering Dutch', {
      reason: error instanceof Error ? error.message : String(error),
    });
    return { locale: 'nl', translate: undefined };
  }
}

export async function getRequestBookingErrors(): Promise<RequestBookingErrors> {
  const { locale, translate } = await languageOfRequest();
  return {
    locale,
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
