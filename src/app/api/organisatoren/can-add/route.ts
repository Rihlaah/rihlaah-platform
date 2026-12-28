import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  checkCanAddOrganizer,
  ForbiddenError,
  LimitReachedError,
  NoSubscriptionError,
  UnauthorizedError,
} from '@/lib/services/organization/organizer-manage-service';

import type { NextRequest } from 'next/server';

function extractAccessToken(request: NextRequest): string | null {
  const authHeader = request.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.substring(7);
}

async function handleGet(request: NextRequest) {
  try {
    const accessToken = extractAccessToken(request);
    if (!accessToken) {
      return NextResponse.json({ error: await serverMessage('access.noToken') }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const organizationId = searchParams.get('organization_id');

    const result = await checkCanAddOrganizer({
      accessToken,
      requestedOrganizationId: organizationId,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    if (error instanceof NoSubscriptionError) {
      return NextResponse.json({ canAdd: false, reason: error.reason });
    }
    if (error instanceof LimitReachedError) {
      return NextResponse.json({
        canAdd: false,
        reason: error.reason,
        currentCount: error.currentCount,
        maxOrganizers: error.maxOrganizers,
      });
    }
    return apiError(await serverMessage('errors.internal'), 500, {
      error: error,
      context: 'organizers-can-add',
    });
  }
}

export const GET = withFailedRequestLog('/api/organisatoren/can-add', handleGet);
