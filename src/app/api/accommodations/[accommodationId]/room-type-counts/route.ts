import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { getRoomTypeCountsForAccommodation } from '@/lib/services/room-assignment/room-type-counts-fetch-service';
import { assertAccommodationOwnership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';

import type { NextRequest } from 'next/server';

async function handleGet(
  _request: NextRequest,
  { params }: { params: Promise<{ accommodationId: string }> },
) {
  try {
    const { accommodationId } = await params;
    await assertAccommodationOwnership(accommodationId);

    const counts = await getRoomTypeCountsForAccommodation(accommodationId);

    return NextResponse.json(counts);
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    return apiError(await serverMessage('errors.internal'), 500, {
      error,
      context: 'room-type-counts',
    });
  }
}

export const GET = withFailedRequestLog(
  '/api/accommodations/[accommodationId]/room-type-counts',
  handleGet,
);
