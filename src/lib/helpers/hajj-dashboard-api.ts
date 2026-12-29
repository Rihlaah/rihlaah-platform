import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { dutchText } from '@/lib/i18n/dutch-text';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import {
  OrganizerAuthError,
  OrganizerForbiddenError,
  OrganizerNotFoundError,
} from '@/lib/services/organizer/organizer-service-errors';

import type { Translate } from '@/lib/i18n/translate';
import type { NextRequest } from 'next/server';

// Card #683: shared response handling of the organiser Hajj dashboard API. Everything here carries
// personal data, so no response is ever cached.

const NO_STORE = { 'Cache-Control': 'no-store' };
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_INTERNAL_ERROR = 500;
const DUTCH = dutchText('hajj.api');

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

/**
 * `translate` reads the root of the `hajj` namespace (a route passes `getRequestTranslator('hajj')`);
 * without one the answers are Dutch.
 */
export async function hajjErrorResponse(
  error: unknown,
  translate?: Translate,
): Promise<NextResponse> {
  const say = (key: string): string => (translate ? translate(`api.${key}`) : DUTCH(key));
  if (error instanceof OrganizerAuthError) {
    return failure(say('notLoggedIn'), HTTP_UNAUTHORIZED);
  }
  if (error instanceof OrganizerForbiddenError) {
    return failure(say('noAccess'), HTTP_FORBIDDEN);
  }
  if (error instanceof OrganizerNotFoundError) {
    return failure(say('notFound'), HTTP_NOT_FOUND);
  }
  const response = apiError(await serverMessage('errors.internal'), HTTP_INTERNAL_ERROR, {
    error,
    context: 'organizer-hajj-dashboard',
  });
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
