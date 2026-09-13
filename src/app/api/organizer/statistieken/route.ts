import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import {
  OrganizerAuthError,
  OrganizerDatabaseError,
  OrganizerForbiddenError,
  OrganizerValidationError,
} from '@/lib/services/organizer/organizer-service-errors';
import { getOrganizerStatistics } from '@/lib/services/organizer/organizer-statistics-service';

import type { NextRequest } from 'next/server';

function mapServiceError(error: unknown): NextResponse {
  if (error instanceof OrganizerValidationError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (error instanceof OrganizerAuthError) {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }
  if (error instanceof OrganizerForbiddenError) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }
  if (error instanceof OrganizerDatabaseError) {
    console.error('[organizer-statistieken] database error:', error);
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'organizer-statistieken' });
  }
  console.error('[organizer-statistieken] unexpected error:', error);
  return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'organizer-statistieken' });
}

export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;

    const stats = await getOrganizerStatistics({
      startDate: searchParams.get('start_date') ?? '',
      endDate: searchParams.get('end_date') ?? '',
      authHeader: req.headers.get('authorization'),
      organizationId: req.headers.get('x-organization-id'),
    });

    return NextResponse.json(stats);
  } catch (error: unknown) {
    return mapServiceError(error);
  }
}
