import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { getOrganizerDashboardTrips } from '@/lib/services/organizer/organizer-dashboard-trips-service';
import {
  OrganizerAuthError,
  OrganizerDatabaseError,
  OrganizerForbiddenError,
} from '@/lib/services/organizer/organizer-service-errors';

import type { NextRequest } from 'next/server';

function mapServiceError(error: unknown): NextResponse {
  if (error instanceof OrganizerAuthError) {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }
  if (error instanceof OrganizerForbiddenError) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }
  if (error instanceof OrganizerDatabaseError) {
    console.error('[organizer-dashboard-trips] database error:', error);
    return apiError(API_ERRORS.INTERNAL, 500, {
      error,
      context: 'organizer-dashboard-trips',
    });
  }
  console.error('[organizer-dashboard-trips] unexpected error:', error);
  return apiError(API_ERRORS.INTERNAL, 500, {
    error,
    context: 'organizer-dashboard-trips',
  });
}

export async function GET(req: NextRequest) {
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
