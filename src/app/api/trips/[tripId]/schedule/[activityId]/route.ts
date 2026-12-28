import { NextResponse } from 'next/server';

import { tripArchivedResponse } from '@/lib/helpers/trip-refusal-response';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { sendAlert } from '@/lib/monitoring/alert';
import { noteRouteError } from '@/lib/observability/failed-requests/failure-slot';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  invalidTimeZoneResponse,
  isInvalidTimeZoneError,
} from '@/lib/services/trip/activity-time-zone-response';
import { deleteActivity, updateActivity } from '@/lib/services/trip/trip-activity-service';
import { assertTripOwnership, TripNotFoundOrForbidden } from '@/lib/services/trip/trip-auth-guard';

import type { NextRequest } from 'next/server';

const HTTP_INTERNAL_SERVER_ERROR = 500;

interface UnhandledErrorReport {
  response: NextResponse;
  eventKey: string;
  title: string;
  tripId: string | undefined;
}

function reportIfUnhandled({
  response,
  eventKey,
  title,
  tripId,
}: UnhandledErrorReport): NextResponse {
  if (response.status >= HTTP_INTERNAL_SERVER_ERROR) {
    void sendAlert({
      severity: 'P1',
      eventKey,
      title,
      tripId,
      context: { status: response.status },
    });
  }
  return response;
}

async function handlePut(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string; activityId: string }> },
) {
  let tripId: string | undefined;
  try {
    let activityId: string;
    ({ tripId, activityId } = await params);
    await assertTripOwnership(tripId);
    const input = await request.json();

    const translate = await getRequestTranslator('trips.apiMessages');
    if (!input.time || !input.name || !input.date) {
      return NextResponse.json({ error: translate('activityFieldsRequired') }, { status: 400 });
    }

    const activity = await updateActivity({ tripId, activityId, input });
    return NextResponse.json({
      success: true,
      activity,
      message: translate('activityUpdated'),
    });
  } catch (error) {
    noteRouteError(error);
    return await mapUpdateError(error, tripId);
  }
}

async function mapUpdateError(error: unknown, tripId: string | undefined): Promise<NextResponse> {
  if (error instanceof TripNotFoundOrForbidden) {
    return NextResponse.json({ error: await serverMessage('errors.notFound') }, { status: 404 });
  }
  if (error instanceof Error && error.message === 'TRIP_ARCHIVED') {
    return await tripArchivedResponse();
  }
  if (isInvalidTimeZoneError(error)) {
    return invalidTimeZoneResponse();
  }
  if (error instanceof Error && error.message === 'ACTIVITY_NOT_FOUND') {
    return NextResponse.json(
      { error: await serverMessage('errors.activityNotFound') },
      { status: 404 },
    );
  }
  return reportIfUnhandled({
    response: NextResponse.json(
      { error: await serverMessage('errors.internal') },
      { status: HTTP_INTERNAL_SERVER_ERROR },
    ),
    eventKey: 'api.trips.schedule.update.unhandled',
    title: 'Unhandled error updating a trip schedule activity',
    tripId,
  });
}

async function handleDelete(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string; activityId: string }> },
) {
  let tripId: string | undefined;
  try {
    let activityId: string;
    ({ tripId, activityId } = await params);
    await assertTripOwnership(tripId);

    await deleteActivity({ tripId, activityId });
    const translate = await getRequestTranslator('trips.apiMessages');
    return NextResponse.json({ success: true, message: translate('activityDeleted') });
  } catch (error) {
    noteRouteError(error);
    if (error instanceof TripNotFoundOrForbidden) {
      return NextResponse.json({ error: await serverMessage('errors.notFound') }, { status: 404 });
    }
    if (error instanceof Error && error.message === 'TRIP_ARCHIVED') {
      return await tripArchivedResponse();
    }
    return reportIfUnhandled({
      response: NextResponse.json(
        { error: await serverMessage('errors.internal') },
        { status: HTTP_INTERNAL_SERVER_ERROR },
      ),
      eventKey: 'api.trips.schedule.delete.unhandled',
      title: 'Unhandled error deleting a trip schedule activity',
      tripId,
    });
  }
}

export const PUT = withFailedRequestLog('/api/trips/[tripId]/schedule/[activityId]', handlePut);
export const DELETE = withFailedRequestLog(
  '/api/trips/[tripId]/schedule/[activityId]',
  handleDelete,
);
