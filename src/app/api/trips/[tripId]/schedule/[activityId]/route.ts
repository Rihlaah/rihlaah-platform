import { NextResponse } from 'next/server';

import { tripArchivedResponse } from '@/lib/helpers/trip-refusal-response';
import { sendAlert } from '@/lib/monitoring/alert';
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

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string; activityId: string }> },
) {
  let tripId: string | undefined;
  try {
    let activityId: string;
    ({ tripId, activityId } = await params);
    await assertTripOwnership(tripId);
    const input = await request.json();

    if (!input.time || !input.name || !input.date) {
      return NextResponse.json({ error: 'Tijd, naam en datum zijn verplicht' }, { status: 400 });
    }

    const activity = await updateActivity({ tripId, activityId, input });
    return NextResponse.json({
      success: true,
      activity,
      message: 'Activiteit succesvol bijgewerkt',
    });
  } catch (error) {
    return mapUpdateError(error, tripId);
  }
}

function mapUpdateError(error: unknown, tripId: string | undefined): NextResponse {
  if (error instanceof TripNotFoundOrForbidden) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  if (error instanceof Error && error.message === 'TRIP_ARCHIVED') {
    return tripArchivedResponse();
  }
  if (isInvalidTimeZoneError(error)) {
    return invalidTimeZoneResponse();
  }
  if (error instanceof Error && error.message === 'ACTIVITY_NOT_FOUND') {
    return NextResponse.json({ error: 'Activity not found' }, { status: 404 });
  }
  return reportIfUnhandled({
    response: NextResponse.json(
      { error: 'Internal server error' },
      { status: HTTP_INTERNAL_SERVER_ERROR },
    ),
    eventKey: 'api.trips.schedule.update.unhandled',
    title: 'Unhandled error updating a trip schedule activity',
    tripId,
  });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string; activityId: string }> },
) {
  let tripId: string | undefined;
  try {
    let activityId: string;
    ({ tripId, activityId } = await params);
    await assertTripOwnership(tripId);

    await deleteActivity({ tripId, activityId });
    return NextResponse.json({ success: true, message: 'Activiteit succesvol verwijderd' });
  } catch (error) {
    if (error instanceof TripNotFoundOrForbidden) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    if (error instanceof Error && error.message === 'TRIP_ARCHIVED') {
      return tripArchivedResponse();
    }
    return reportIfUnhandled({
      response: NextResponse.json(
        { error: 'Internal server error' },
        { status: HTTP_INTERNAL_SERVER_ERROR },
      ),
      eventKey: 'api.trips.schedule.delete.unhandled',
      title: 'Unhandled error deleting a trip schedule activity',
      tripId,
    });
  }
}
