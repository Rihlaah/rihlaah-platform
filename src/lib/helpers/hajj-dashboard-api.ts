import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import {
  OrganizerAuthError,
  OrganizerForbiddenError,
  OrganizerNotFoundError,
} from '@/lib/services/organizer/organizer-service-errors';

import type { NextRequest } from 'next/server';

// Card #683: shared response handling of the organiser Hajj dashboard API. Everything here carries
// personal data, so no response is ever cached.

const NO_STORE = { 'Cache-Control': 'no-store' };
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_INTERNAL_ERROR = 500;

export function hajjCallerOf(request: NextRequest) {
  return {
    authHeader: request.headers.get('authorization'),
    organizationId: request.headers.get('x-organization-id'),
  };
}

export function hajjJson(body: unknown): NextResponse {
  return NextResponse.json(body, { headers: NO_STORE });
}

function failure(message: string, status: number): NextResponse {
  return NextResponse.json({ error: message }, { status, headers: NO_STORE });
}

export function hajjErrorResponse(error: unknown): NextResponse {
  if (error instanceof OrganizerAuthError) {
    return failure('Niet ingelogd', HTTP_UNAUTHORIZED);
  }
  if (error instanceof OrganizerForbiddenError) {
    return failure('Geen toegang', HTTP_FORBIDDEN);
  }
  if (error instanceof OrganizerNotFoundError) {
    return failure('Niet gevonden', HTTP_NOT_FOUND);
  }
  const response = apiError(API_ERRORS.INTERNAL, HTTP_INTERNAL_ERROR, {
    error,
    context: 'organizer-hajj-dashboard',
  });
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
