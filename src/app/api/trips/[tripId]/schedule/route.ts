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
import { isTripArchivedById } from '@/lib/services/trip/trip-archive-guard';
import { assertTripOwnership, TripNotFoundOrForbidden } from '@/lib/services/trip/trip-auth-guard';
import {
  createSingleActivity,
  fetchTripActivities,
  generateBulkActivities,
  insertActivityNotification,
} from '@/lib/services/trip/trip-schedule-service';

import type { CreateSingleActivityInput } from '@/lib/services/trip/trip-schedule-service';
import type { NextRequest } from 'next/server';

const HTTP_INTERNAL_SERVER_ERROR = 500;

function reportIfUnhandled(response: NextResponse, tripId: string | undefined): NextResponse {
  if (response.status >= HTTP_INTERNAL_SERVER_ERROR) {
    void sendAlert({
      severity: 'P1',
      eventKey: 'api.trips.schedule.create.unhandled',
      title: 'Unhandled error creating trip schedule activities',
      tripId,
      context: { status: response.status },
    });
  }
  return response;
}

async function mapSchedulePostError(error: unknown): Promise<NextResponse> {
  if (isInvalidTimeZoneError(error)) {
    return invalidTimeZoneResponse();
  }
  if (error instanceof TripNotFoundOrForbidden) {
    return NextResponse.json({ error: await serverMessage('errors.notFound') }, { status: 404 });
  }
  if (error instanceof Error && error.message === 'ACTIVITIES_EXIST') {
    return NextResponse.json(
      { error: await serverMessage('errors.systemActivitiesExist'), hasExistingActivities: true },
      { status: 409 },
    );
  }
  if (error instanceof Error && error.message.startsWith('Trip not found')) {
    return NextResponse.json(
      { error: await serverMessage('errors.tripNotFound') },
      { status: 404 },
    );
  }
  return NextResponse.json({ error: await serverMessage('errors.internal') }, { status: 500 });
}

type ScheduleMutationBody = Partial<CreateSingleActivityInput> & { overwrite?: boolean };

async function dispatchScheduleMutation(
  tripId: string,
  body: ScheduleMutationBody,
  authUserId: string,
): Promise<NextResponse> {
  if (body.date && body.time && body.name) {
    const activity = await createSingleActivity(tripId, body as CreateSingleActivityInput);
    const translate = await getRequestTranslator('trips.apiMessages');

    if (body.send_notification) {
      try {
        await insertActivityNotification(tripId, authUserId, body.target_group ?? 'all');
      } catch {
        // intentionally ignored
      }
    }

    return NextResponse.json({
      success: true,
      activity,
      message: translate('activityCreated'),
    });
  }

  const activities = await generateBulkActivities(tripId, body.overwrite ?? false);
  const translate = await getRequestTranslator('trips.apiMessages');
  return NextResponse.json({
    success: true,
    activities,
    message: translate('systemActivitiesUpdated'),
  });
}

async function handlePost(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  let tripId: string | undefined;
  try {
    ({ tripId } = await params);

    const user = await assertTripOwnership(tripId);

    if (await isTripArchivedById(tripId)) {
      return await tripArchivedResponse();
    }

    const body = await request.json();
    return await dispatchScheduleMutation(tripId, body, user.authUserId);
  } catch (error) {
    noteRouteError(error);
    return reportIfUnhandled(await mapSchedulePostError(error), tripId);
  }
}

async function handleGet(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  try {
    const { tripId } = await params;
    await assertTripOwnership(tripId);
    const activities = await fetchTripActivities(tripId);
    return NextResponse.json({ activities });
  } catch (error) {
    noteRouteError(error);
    if (error instanceof TripNotFoundOrForbidden) {
      return NextResponse.json({ error: await serverMessage('errors.notFound') }, { status: 404 });
    }
    return NextResponse.json({ error: await serverMessage('errors.internal') }, { status: 500 });
  }
}

export const POST = withFailedRequestLog('/api/trips/[tripId]/schedule', handlePost);
export const GET = withFailedRequestLog('/api/trips/[tripId]/schedule', handleGet);
