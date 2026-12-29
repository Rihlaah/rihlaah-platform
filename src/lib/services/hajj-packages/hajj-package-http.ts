import { NextResponse } from 'next/server';

import { ZodError } from 'zod';

import { hajjErrorResponse } from '@/lib/helpers/hajj-dashboard-api';
import { getRequestTranslator } from '@/lib/i18n/server/translator';

import {
  HajjPackageInUseError,
  HajjPackagePermissionError,
  HajjPackageTripError,
} from './hajj-package-errors';

import type { Translate } from '@/lib/i18n/translate';

// Card #765: how the package routes answer, as the season routes do (#683): never cached, a wrong
// input is 422 with a message per field, and the messages follow the language of the request.

const NO_STORE = { 'Cache-Control': 'no-store' };
const HTTP_FORBIDDEN = 403;
const HTTP_CONFLICT = 409;
const HTTP_UNPROCESSABLE = 422;

export interface HajjPackageTranslators {
  /** The `hajj` catalog: the answers every Hajj route shares. */
  hajj: Translate;
  packages: Translate;
}

export async function hajjPackageTranslators(): Promise<HajjPackageTranslators> {
  return {
    hajj: await getRequestTranslator('hajj'),
    packages: await getRequestTranslator('hajjSeasons.packages'),
  };
}

/** The `hajjSeasons.packages.validation` translator the schema asks for. */
export function packageValidationTranslator({ packages }: HajjPackageTranslators): Translate {
  return (key, values) => packages(`validation.${key}`, values);
}

function failure(status: number, body: Record<string, unknown>): NextResponse {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

export async function hajjPackageErrorResponse(
  error: unknown,
  translators: HajjPackageTranslators,
): Promise<NextResponse> {
  const { packages } = translators;
  if (error instanceof ZodError) {
    return failure(HTTP_UNPROCESSABLE, {
      error: packages('api.checkFields'),
      fields: error.flatten().fieldErrors,
    });
  }
  if (error instanceof HajjPackageTripError) {
    const message = packages('api.tripInvalid');
    return failure(HTTP_UNPROCESSABLE, { error: message, fields: { tripId: [message] } });
  }
  if (error instanceof HajjPackageInUseError) {
    return failure(HTTP_CONFLICT, { error: packages('api.inUse') });
  }
  if (error instanceof HajjPackagePermissionError) {
    return failure(HTTP_FORBIDDEN, { error: packages('api.noPermission') });
  }
  return hajjErrorResponse(error, translators.hajj);
}
