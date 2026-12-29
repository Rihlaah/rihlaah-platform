import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { getRoomAssignmentsForAccommodation } from '@/lib/services/room-assignment/room-assignments-fetch-service';
import { assertAccommodationOwnership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';

import type { NextRequest } from 'next/server';

async function handleGet(
  _request: NextRequest,
  { params }: { params: Promise<{ accommodationId: string }> },
) {
  try {
    const { accommodationId } = await params;
    await assertAccommodationOwnership(accommodationId);

    const assignments = await getRoomAssignmentsForAccommodation(accommodationId);

    return NextResponse.json(assignments);
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    return apiError(await serverMessage('errors.internal'), 500, {
      error,
      context: 'room-assignments',
    });
  }
}

export const GET = withFailedRequestLog(
  '/api/accommodations/[accommodationId]/room-assignments',
  handleGet,
);
