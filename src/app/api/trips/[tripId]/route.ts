import { NextResponse } from 'next/server';

import { tripHasBookingsResponse } from '@/lib/helpers/trip-refusal-response';
import { sendAlert } from '@/lib/monitoring/alert';
import { assertTripOwnership, TripNotFoundOrForbidden } from '@/lib/services/trip/trip-auth-guard';
import { deleteTripWithoutBookings } from '@/lib/services/trip/trip-delete-service';

import type { NextRequest } from 'next/server';

const HTTP_FORBIDDEN = 403;
const HTTP_INTERNAL_SERVER_ERROR = 500;
const FORBIDDEN_BODY = { code: 'FORBIDDEN', error: 'Geen toegang.' };
const GENERIC_BODY = {
  code: 'INTERNAL',
  error: 'Er is een fout opgetreden. Probeer het later opnieuw.',
};

function reportDeleteFailure(tripId: string | undefined): NextResponse {
  void sendAlert({
    severity: 'P3',
    eventKey: 'api.trips.delete.unhandled',
    title: 'Unhandled error deleting a trip',
    tripId,
  });
  return NextResponse.json(GENERIC_BODY, { status: HTTP_INTERNAL_SERVER_ERROR });
}

/**
 * Deletes a trip of the caller's organization (card #506). A trip with
 * bookings that are not cancelled answers 409 TRIP_HAS_BOOKINGS.
 */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  let tripId: string | undefined;
  try {
    ({ tripId } = await params);
    await assertTripOwnership(tripId);
    const outcome = await deleteTripWithoutBookings(tripId);
    if (!outcome.deleted) {
      return tripHasBookingsResponse(outcome.activeBookingCount);
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof TripNotFoundOrForbidden) {
      return NextResponse.json(FORBIDDEN_BODY, { status: HTTP_FORBIDDEN });
    }
    console.error('[api/trips/delete]', error);
    return reportDeleteFailure(tripId);
  }
}
