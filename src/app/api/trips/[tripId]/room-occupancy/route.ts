import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { assertTripOwnership, TripNotFoundOrForbidden } from '@/lib/services/trip/trip-auth-guard';
import { getRoomOccupancyForTrip } from '@/lib/services/trip/trip-room-occupancy-service';

import type { NextRequest } from 'next/server';

async function handleGet(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  try {
    const { tripId } = await params;

    await assertTripOwnership(tripId);

    const accommodations = await getRoomOccupancyForTrip(tripId);

    if (!accommodations) {
      return NextResponse.json({
        accommodations: [],
        success: true,
        message: await serverMessage('messages.noAccommodations'),
      });
    }

    // Perf: occupancy is fetched on tab activation inside the trip-detail page
    // and is frequently re-requested as users switch tabs. A short browser-only
    // cache window absorbs those repeat requests without re-querying Postgres.
    // 'private' keeps it out of shared/CDN caches so per-trip responses cannot
    // be served across users.
    return NextResponse.json(
      { accommodations, success: true },
      {
        headers: {
          'Cache-Control': 'private, max-age=30, stale-while-revalidate=60',
        },
      },
    );
  } catch (error) {
    if (error instanceof TripNotFoundOrForbidden) {
      return NextResponse.json({ error: await serverMessage('errors.notFound') }, { status: 404 });
    }
    return apiError(await serverMessage('errors.internal'), 500, {
      error: error,
      context: 'room-occupancy',
    });
  }
}

export const GET = withFailedRequestLog('/api/trips/[tripId]/room-occupancy', handleGet);
