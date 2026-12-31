import { NextResponse } from 'next/server';

import { ZodError } from 'zod';

import {
  hajjPackageErrorResponse,
  type HajjPackageTranslators,
} from '@/lib/services/hajj-packages/hajj-package-http';

import { HajjOverviewRejectedError, type HajjOverviewRejection } from './overview-editor-errors';

import type { Translate } from '@/lib/i18n/translate';

// How the overview route answers: as the package routes do, but a wrong input is named by its full
// path (`flights.0.outbound.departureTime`), because the form is nested.

const NO_STORE = { 'Cache-Control': 'no-store' };
const HTTP_UNPROCESSABLE = 422;

/** `translate` reads the root of `hajjSeasons.packages`. */
const REJECTION_MESSAGES: Record<HajjOverviewRejection, (translate: Translate) => string> = {
  TOO_MANY_STAYS: (translate) => translate('overview.validation.tooManyStays'),
  TOO_MANY_FLIGHTS: (translate) => translate('overview.validation.tooManyFlights'),
  ACCOMMODATION_NOT_FOUND: (translate) => translate('overview.api.hotelGone'),
  AIRLINE_NOT_FOUND: (translate) => translate('overview.api.airlineGone'),
  AIRPORT_NOT_FOUND: (translate) => translate('overview.api.airportGone'),
  INVALID_PAYLOAD: (translate) => translate('overview.api.invalid'),
};

/** The `hajjSeasons.packages.overview.validation` translator the schema asks for. */
export function overviewValidationTranslator({ packages }: HajjPackageTranslators): Translate {
  return (key, values) => packages(`overview.validation.${key}`, values);
}

function unprocessable(error: string, fields: Record<string, string[]>): NextResponse {
  return NextResponse.json({ error, fields }, { status: HTTP_UNPROCESSABLE, headers: NO_STORE });
}

function fieldsByPath(error: ZodError): Record<string, string[]> {
  const fields: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const path = issue.path.join('.');
    fields[path] = [...(fields[path] ?? []), issue.message];
  }
  return fields;
}

export async function hajjOverviewErrorResponse(
  error: unknown,
  translators: HajjPackageTranslators,
): Promise<NextResponse> {
  if (error instanceof ZodError) {
    return unprocessable(translators.packages('api.checkFields'), fieldsByPath(error));
  }
  if (error instanceof HajjOverviewRejectedError) {
    const message = REJECTION_MESSAGES[error.reason](translators.packages);
    return unprocessable(message, error.field ? { [error.field]: [message] } : {});
  }
  return hajjPackageErrorResponse(error, translators);
}
