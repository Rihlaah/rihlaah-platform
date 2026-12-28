import { NextResponse } from 'next/server';

import { tripHasBookingsResponse } from '@/lib/helpers/trip-refusal-response';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { sendAlert } from '@/lib/monitoring/alert';
import { noteRouteError } from '@/lib/observability/failed-requests/failure-slot';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { assertTripOwnership, TripNotFoundOrForbidden } from '@/lib/services/trip/trip-auth-guard';
import { deleteTripWithoutBookings } from '@/lib/services/trip/trip-delete-service';

import type { NextRequest } from 'next/server';

const HTTP_FORBIDDEN = 403;
const HTTP_INTERNAL_SERVER_ERROR = 500;
async function reportDeleteFailure(tripId: string | undefined): Promise<NextResponse> {
  void sendAlert({
    severity: 'P3',
    eventKey: 'api.trips.delete.unhandled',
    title: 'Unhandled error deleting a trip',
    tripId,
  });
  const translate = await getRequestTranslator('trips.refusals');
  return NextResponse.json(
    { code: 'INTERNAL', error: translate('generic') },
    { status: HTTP_INTERNAL_SERVER_ERROR },
  );
}

/**
 * Deletes a trip of the caller's organization (card #506). A trip with
 * bookings (cancelled included) answers 409 TRIP_HAS_BOOKINGS.
 */
async function handleDelete(
  _request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  let tripId: string | undefined;
  try {
    ({ tripId } = await params);
    await assertTripOwnership(tripId);
    const outcome = await deleteTripWithoutBookings(tripId);
    if (!outcome.deleted) {
      return await tripHasBookingsResponse(outcome.bookingCount);
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    noteRouteError(error);
    if (error instanceof TripNotFoundOrForbidden) {
      const translate = await getRequestTranslator('trips.refusals');
      return NextResponse.json(
        { code: 'FORBIDDEN', error: translate('forbidden') },
        { status: HTTP_FORBIDDEN },
      );
    }
    console.error('[api/trips/delete]', error);
    return await reportDeleteFailure(tripId);
  }
}

export const DELETE = withFailedRequestLog('/api/trips/[tripId]', handleDelete);
