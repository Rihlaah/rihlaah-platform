import { NextResponse } from 'next/server';

import { ZodError } from 'zod';

import { hajjErrorResponse } from '@/lib/helpers/hajj-dashboard-api';

import {
  HajjSeasonConflictError,
  HajjSeasonPermissionError,
  HajjSeasonStateError,
} from './hajj-season-errors';

import type { NextRequest } from 'next/server';

// Card #683: how the season routes answer. Like the rest of the organiser Hajj API nothing is
// cached; a wrong input is 422 with the Dutch message per field, so the form can show it next to
// the field.

const NO_STORE = { 'Cache-Control': 'no-store' };
const HTTP_FORBIDDEN = 403;
const HTTP_CONFLICT = 409;
const HTTP_UNPROCESSABLE = 422;
const CHECK_FIELDS_MESSAGE = 'Controleer de gemarkeerde velden.';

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

export function hajjSeasonErrorResponse(error: unknown): NextResponse {
  if (error instanceof ZodError) {
    return failure(HTTP_UNPROCESSABLE, {
      error: CHECK_FIELDS_MESSAGE,
      fields: error.flatten().fieldErrors,
    });
  }
  if (error instanceof HajjSeasonConflictError) {
    return failure(HTTP_UNPROCESSABLE, {
      error: error.message,
      fields: { [error.field]: [error.message] },
    });
  }
  if (error instanceof HajjSeasonPermissionError) {
    return failure(HTTP_FORBIDDEN, { error: error.message });
  }
  if (error instanceof HajjSeasonStateError) {
    return failure(HTTP_CONFLICT, { error: error.message });
  }
  return hajjErrorResponse(error);
}
