import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { authenticateOrganizer } from '@/lib/services/organizer/organizer-auth';
import {
  OrganizerAuthError,
  OrganizerForbiddenError,
} from '@/lib/services/organizer/organizer-service-errors';
import { arePublicPagesOff } from '@/lib/services/sites/public-pages-rule';

import type { NextRequest } from 'next/server';

const NO_STORE = { 'Cache-Control': 'no-store' };
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_INTERNAL_SERVER_ERROR = 500;

async function failure(error: unknown): Promise<NextResponse> {
  const response = await failureResponse(error);
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

async function failureResponse(error: unknown): Promise<NextResponse> {
  if (error instanceof OrganizerAuthError) {
    return apiError(await serverMessage('access.unauthorized'), HTTP_UNAUTHORIZED);
  }
  if (error instanceof OrganizerForbiddenError) {
    return apiError(await serverMessage('access.forbidden'), HTTP_FORBIDDEN);
  }
  return apiError(await serverMessage('errors.internal'), HTTP_INTERNAL_SERVER_ERROR, {
    error,
    context: 'organizer-public-pages',
  });
}

// Card #756: whether Rihlaah hosts public booking and Hajj pages for the organization of the
// session (false when its website runs on the site API). The dashboard reads it to show a notice
// instead of a Rihlaah address. One boolean: the browser never learns about sites or keys.
async function handleGet(request: NextRequest) {
  try {
    const { organizationId } = await authenticateOrganizer(
      request.headers.get('authorization'),
      request.headers.get('x-organization-id'),
    );
    return NextResponse.json(
      { publicPagesOff: await arePublicPagesOff(organizationId) },
      { headers: NO_STORE },
    );
  } catch (error) {
    return failure(error);
  }
}

export const GET = withFailedRequestLog('/api/organizer/public-pages', handleGet);
