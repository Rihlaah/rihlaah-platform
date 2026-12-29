import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { tripArchivedResponse } from '@/lib/helpers/trip-refusal-response';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { sendAlert } from '@/lib/monitoring/alert';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { assertTripOwnership, TripNotFoundOrForbidden } from '@/lib/services/trip/trip-auth-guard';
import { refreshGroups } from '@/lib/services/trip/trip-group-refresh-service';

import type { NextRequest } from 'next/server';

async function handlePost(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  let tripId: string | undefined;
  try {
    ({ tripId } = await params);

    await assertTripOwnership(tripId);

    const result = await refreshGroups(tripId);

    if (!result) {
      return NextResponse.json(
        { error: await serverMessage('errors.tripNotFound') },
        { status: 404 },
      );
    }

    if (result.pilgrimsAssigned === 0 && result.groupsCreated === 0) {
      return NextResponse.json({ message: await serverMessage('messages.noPilgrimsToAssign') });
    }

    return NextResponse.json({
      message: await serverMessage('messages.groupsRefreshed'),
      ...result,
    });
  } catch (error) {
    if (error instanceof TripNotFoundOrForbidden) {
      return NextResponse.json({ error: await serverMessage('errors.notFound') }, { status: 404 });
    }
    if (error instanceof Error && error.message === 'TRIP_ARCHIVED') {
      return await tripArchivedResponse();
    }
    void sendAlert({
      severity: 'P3',
      eventKey: 'api.trips.refresh-groups.unhandled',
      title: 'Unhandled error refreshing trip groups',
      tripId,
    });
    return apiError(await serverMessage('errors.internal'), 500, {
      error: error,
      context: 'refresh-groups',
    });
  }
}

export const POST = withFailedRequestLog('/api/trips/[tripId]/refresh-groups', handlePost);
