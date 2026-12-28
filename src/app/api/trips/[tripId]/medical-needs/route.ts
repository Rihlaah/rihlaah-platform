import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { assertTripOwnership, TripNotFoundOrForbidden } from '@/lib/services/trip/trip-auth-guard';
import { getMedicalNeedsForTrip } from '@/lib/services/trip/trip-medical-needs-service';

import type { NextRequest } from 'next/server';

async function handleGet(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  try {
    const { tripId } = await params;

    await assertTripOwnership(tripId);

    const result = await getMedicalNeedsForTrip(tripId);

    if (!result) {
      return NextResponse.json({
        medicalConditions: [],
        mobilityNeeds: { wheelchair: 0 },
        totalPilgrims: 0,
        success: true,
        message: await serverMessage('messages.noPilgrimsForTrip'),
      });
    }

    return NextResponse.json({ ...result, success: true });
  } catch (error) {
    if (error instanceof TripNotFoundOrForbidden) {
      return NextResponse.json({ error: await serverMessage('errors.notFound') }, { status: 404 });
    }
    return apiError(await serverMessage('errors.internal'), 500, {
      error: error,
      context: 'medical-needs',
    });
  }
}

export const GET = withFailedRequestLog('/api/trips/[tripId]/medical-needs', handleGet);
