import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { fetchOrganizationAppName } from '@/lib/repositories/client-app-repository';
import { assertOrgMembership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import { isUuid } from '@/lib/utils/uuid';

import type { NextRequest } from 'next/server';

const HTTP_BAD_REQUEST = 400;
const HTTP_INTERNAL_SERVER_ERROR = 500;

// Card #817: the name of the organization's own app, so the team and pilgrim
// pages can say where begeleiders and pilgrims sign in. Null without an own app.
async function handleGet(request: NextRequest) {
  try {
    const organizationId = request.nextUrl.searchParams.get('organizationId');
    if (!isUuid(organizationId)) {
      return NextResponse.json(
        { error: await serverMessage('access.organizationIdRequired') },
        { status: HTTP_BAD_REQUEST },
      );
    }
    await assertOrgMembership(organizationId);
    return NextResponse.json({ appName: await fetchOrganizationAppName(organizationId) });
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    return apiError(await serverMessage('errors.internal'), HTTP_INTERNAL_SERVER_ERROR, {
      error,
      context: 'organizer-own-app',
    });
  }
}

export const GET = withFailedRequestLog('/api/organizer/own-app', handleGet);
