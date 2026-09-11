import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { sendAlert } from '@/lib/monitoring/alert';
import { assertTripOwnership, TripNotFoundOrForbidden } from '@/lib/services/trip/trip-auth-guard';
import { refreshGroups } from '@/lib/services/trip/trip-group-refresh-service';

import type { NextRequest } from 'next/server';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  let tripId: string | undefined;
  try {
    ({ tripId } = await params);

    await assertTripOwnership(tripId);

    const result = await refreshGroups(tripId);

    if (!result) {
      return NextResponse.json({ error: 'Trip not found' }, { status: 404 });
    }

    if (result.pilgrimsAssigned === 0 && result.groupsCreated === 0) {
      return NextResponse.json({ message: 'No pilgrims to assign to groups' });
    }

    return NextResponse.json({
      message: 'Groups refreshed successfully',
      ...result,
    });
  } catch (error) {
    if (error instanceof TripNotFoundOrForbidden) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    if (error instanceof Error && error.message === 'TRIP_ARCHIVED') {
      return NextResponse.json(
        { error: 'Cannot refresh groups for archived trips' },
        { status: 403 },
      );
    }
    void sendAlert({
      severity: 'P3',
      eventKey: 'api.trips.refresh-groups.unhandled',
      title: 'Unhandled error refreshing trip groups',
      tripId,
    });
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'refresh-groups' });
  }
}
