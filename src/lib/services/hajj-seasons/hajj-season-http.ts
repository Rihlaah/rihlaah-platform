import { NextResponse } from 'next/server';

import { ZodError } from 'zod';

import { hajjErrorResponse } from '@/lib/helpers/hajj-dashboard-api';
import { dutchText } from '@/lib/i18n/dutch-text';

import {
  HajjSeasonConflictError,
  HajjSeasonPermissionError,
  HajjSeasonStateError,
} from './hajj-season-errors';

import type { Translate } from '@/lib/i18n/translate';
import type { NextRequest } from 'next/server';

// Card #683: how the season routes answer. Like the rest of the organiser Hajj API nothing is
// cached; a wrong input is 422 with the Dutch message per field, so the form can show it next to
// the field. The messages follow the language of the request (`translate` reads the `hajj`
// namespace); without one they are Dutch.

const NO_STORE = { 'Cache-Control': 'no-store' };
const HTTP_FORBIDDEN = 403;
const HTTP_CONFLICT = 409;
const HTTP_UNPROCESSABLE = 422;

function failure(status: number, body: Record<string, unknown>): NextResponse {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

/** The JSON body, or null when there is none: the schema then names what is missing. */
export async function readJsonBody(request: NextRequest): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

const DUTCH = dutchText('hajj');

/** The `hajj.seasonForm.validation` translator, from the root `hajj` translator of the request. */
export function seasonValidationTranslator(translate: Translate): Translate {
  return (key, values) => translate(`seasonForm.validation.${key}`, values);
}

function conflictMessage(error: HajjSeasonConflictError, translate: Translate): string {
  const key = error.field === 'hijriYear' ? 'conflictHijriYear' : 'conflictLabel';
  return translate(`seasonForm.api.${key}`);
}

export async function hajjSeasonErrorResponse(
  error: unknown,
  translate: Translate = DUTCH,
): Promise<NextResponse> {
  if (error instanceof ZodError) {
    return failure(HTTP_UNPROCESSABLE, {
      error: translate('seasonForm.api.checkFields'),
      fields: error.flatten().fieldErrors,
    });
  }
  if (error instanceof HajjSeasonConflictError) {
    const message = conflictMessage(error, translate);
    return failure(HTTP_UNPROCESSABLE, { error: message, fields: { [error.field]: [message] } });
  }
  if (error instanceof HajjSeasonPermissionError) {
    return failure(HTTP_FORBIDDEN, { error: translate('seasonForm.api.noPermission') });
  }
  if (error instanceof HajjSeasonStateError) {
    return failure(HTTP_CONFLICT, { error: translate('seasonForm.api.state') });
  }
  return hajjErrorResponse(error, translate);
}
