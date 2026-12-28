import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { getOrganizerDashboardTrips } from '@/lib/services/organizer/organizer-dashboard-trips-service';
import {
  OrganizerAuthError,
  OrganizerDatabaseError,
  OrganizerForbiddenError,
} from '@/lib/services/organizer/organizer-service-errors';

import type { NextRequest } from 'next/server';

async function mapServiceError(error: unknown): Promise<NextResponse> {
  if (error instanceof OrganizerAuthError) {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }
  if (error instanceof OrganizerForbiddenError) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }
  if (error instanceof OrganizerDatabaseError) {
    console.error('[organizer-dashboard-trips] database error:', error);
    return apiError(await serverMessage('errors.internal'), 500, {
      error,
      context: 'organizer-dashboard-trips',
    });
  }
  console.error('[organizer-dashboard-trips] unexpected error:', error);
  return apiError(await serverMessage('errors.internal'), 500, {
    error,
    context: 'organizer-dashboard-trips',
  });
}

async function handleGet(req: NextRequest) {
  try {
    const trips = await getOrganizerDashboardTrips({
      authHeader: req.headers.get('authorization'),
      organizationId: req.headers.get('x-organization-id'),
    });
    return NextResponse.json(trips);
  } catch (error: unknown) {
    return mapServiceError(error);
  }
}

export const GET = withFailedRequestLog('/api/organizer/dashboard-trips', handleGet);
