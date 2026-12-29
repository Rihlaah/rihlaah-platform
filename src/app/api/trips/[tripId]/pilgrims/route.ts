import { NextResponse } from 'next/server';

import { isAppDisabled } from '@/lib/auth/app-disabled';
import { appDisabledResponse } from '@/lib/auth/app-disabled-response';
import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { sendAlert } from '@/lib/monitoring/alert';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { localizeTripApiMessage } from '@/lib/services/trip/trip-api-messages';
import {
  type AddPilgrimResult,
  addPilgrimToTrip,
} from '@/lib/services/trip/trip-pilgrim-link-service';

import type { Translate } from '@/lib/i18n/translate';
import type { NextRequest } from 'next/server';

const HTTP_CONFLICT = 409;

// Must match the trip_pilgrims.room_type_booked CHECK constraint.
const ALLOWED_ROOM_TYPES_BOOKED = ['1-persoons', '2-persoons', '3-persoons', '4-persoons'] as const;

function isValidRoomTypeBooked(
  value: unknown,
): value is (typeof ALLOWED_ROOM_TYPES_BOOKED)[number] {
  return (
    typeof value === 'string' && (ALLOWED_ROOM_TYPES_BOOKED as readonly string[]).includes(value)
  );
}

function linkResultResponse(
  result: AddPilgrimResult,
  tripId: string,
  translate: Translate,
): NextResponse {
  if (result.authError) {
    return NextResponse.json({ error: result.authError }, { status: result.authStatus ?? 401 });
  }

  if (result.notFoundError) {
    return NextResponse.json(
      { error: localizeTripApiMessage(result.notFoundError, translate) },
      { status: 404 },
    );
  }

  if (result.conflictError) {
    return NextResponse.json(
      { error: localizeTripApiMessage(result.conflictError, translate) },
      { status: HTTP_CONFLICT },
    );
  }

  if (result.dbError) {
    void sendAlert({
      severity: 'P3',
      eventKey: 'api.trips.pilgrims.add.unhandled',
      title: 'Unhandled error linking a pilgrim to a trip',
      tripId,
      context: { reason: 'db_error' },
    });
    return NextResponse.json({ error: result.dbError }, { status: 500 });
  }

  return NextResponse.json({
    success: true,
    data: result.linkData,
    accountPagesMissing: result.accountPagesMissing,
  });
}

async function handlePost(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  let tripId: string | undefined;
  try {
    ({ tripId } = await params);
    const body = await request.json();
    const { pilgrimId, roomTypeBooked } = body;

    const translate = await getRequestTranslator('trips.apiMessages');
    if (!pilgrimId) {
      return NextResponse.json({ error: translate('pilgrimIdRequired') }, { status: 400 });
    }

    if (!isValidRoomTypeBooked(roomTypeBooked)) {
      return NextResponse.json({ error: translate('roomTypeInvalid') }, { status: 400 });
    }

    const authHeader = request.headers.get('authorization');
    const result = await addPilgrimToTrip({ authHeader, tripId, pilgrimId, roomTypeBooked });

    return linkResultResponse(result, tripId, translate);
  } catch (error) {
    if (isAppDisabled(error)) {
      return appDisabledResponse();
    }
    void sendAlert({
      severity: 'P3',
      eventKey: 'api.trips.pilgrims.add.unhandled',
      title: 'Unhandled error linking a pilgrim to a trip',
      tripId,
      context: { reason: 'exception' },
    });
    return apiError(await serverMessage('errors.internal'), 500, {
      error: error,
      context: 'trips/pilgrims',
    });
  }
}

export const POST = withFailedRequestLog('/api/trips/[tripId]/pilgrims', handlePost);
