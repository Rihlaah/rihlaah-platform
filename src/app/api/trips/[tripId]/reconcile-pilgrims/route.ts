import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { sendAlert } from '@/lib/monitoring/alert';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { requestAppAccessRun } from '@/lib/services/app-access/app-access-run';
import { assertTripOwnership, TripNotFoundOrForbidden } from '@/lib/services/trip/trip-auth-guard';

import type { NextRequest } from 'next/server';

async function handlePost(
  _request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  let tripId: string | undefined;
  try {
    ({ tripId } = await params);

    await assertTripOwnership(tripId);

    await requestAppAccessRun({ tripId });

    return NextResponse.json({ success: true }, { status: 202 });
  } catch (error) {
    if (error instanceof TripNotFoundOrForbidden) {
      return NextResponse.json({ error: await serverMessage('errors.notFound') }, { status: 404 });
    }
    console.error('[trips/reconcile-pilgrims] Edge Function trigger failed:', error);
    void sendAlert({
      severity: 'P3',
      eventKey: 'api.trips.reconcile-pilgrims.unhandled',
      title: 'Unhandled error triggering pilgrim-status reconciliation',
      tripId,
    });
    const translate = await getRequestTranslator('trips.refusals');
    return apiError(translate('reconcileFailed'), 500, {
      error,
      context: 'reconcile-pilgrims',
    });
  }
}

export const POST = withFailedRequestLog('/api/trips/[tripId]/reconcile-pilgrims', handlePost);
