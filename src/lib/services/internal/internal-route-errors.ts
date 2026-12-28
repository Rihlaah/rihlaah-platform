import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { noteRouteError } from '@/lib/observability/failed-requests/failure-slot';

import { verifyAdminSecret } from './internal-auth';
import {
  InternalAuthError,
  InternalConfigError,
  InternalEmailError,
  InternalNotFoundError,
  InternalValidationError,
} from './internal-service-errors';

import type { NextRequest } from 'next/server';

const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_NOT_FOUND = 404;
const HTTP_INTERNAL_SERVER_ERROR = 500;

/** Maps the Internal* service errors to the response shapes the sibling mail routes use. */
export function mapInternalError(error: unknown, context: string): NextResponse {
  noteRouteError(error);
  if (error instanceof InternalConfigError) {
    return NextResponse.json(
      { error: 'Server configuration error' },
      { status: HTTP_INTERNAL_SERVER_ERROR },
    );
  }
  if (error instanceof InternalAuthError) {
    return NextResponse.json(
      { error: 'Unauthorized: Invalid admin secret' },
      { status: HTTP_UNAUTHORIZED },
    );
  }
  if (error instanceof InternalValidationError) {
    return NextResponse.json({ error: error.message }, { status: HTTP_BAD_REQUEST });
  }
  if (error instanceof InternalNotFoundError) {
    return NextResponse.json({ error: error.message }, { status: HTTP_NOT_FOUND });
  }
  if (error instanceof InternalEmailError) {
    console.error(`[${context}] email send failed:`, error.details);
    return NextResponse.json(
      { error: 'Failed to send email' },
      { status: HTTP_INTERNAL_SERVER_ERROR },
    );
  }
  return apiError(API_ERRORS.INTERNAL, HTTP_INTERNAL_SERVER_ERROR, { error, context });
}

/** Verifies x-admin-secret and returns the parsed JSON body (401 / 400 are thrown as Internal* errors). */
export async function readAuthorizedJsonBody(request: NextRequest): Promise<unknown> {
  verifyAdminSecret(request.headers.get('x-admin-secret'));
  try {
    return await request.json();
  } catch {
    throw new InternalValidationError('Request body must be valid JSON');
  }
}
