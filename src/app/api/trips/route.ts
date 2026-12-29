import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { validateBodyInRequestLanguage } from '@/lib/helpers/api-validation';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { sendAlert } from '@/lib/monitoring/alert';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { createTrip } from '@/lib/services/trip/trip-create-service';
import { localizeRefusalText, tripLimitMessage } from '@/lib/services/trip/trip-refusals';
import { createTripSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

async function handlePost(req: NextRequest) {
  let organizationId: string | undefined;
  try {
    const body = await req.json();
    const validation = await validateBodyInRequestLanguage(createTripSchema, body);
    if (!validation.success) {
      return validation.response;
    }

    const { formData } = validation.data;
    ({ organizationId } = validation.data);
    const authHeader = req.headers.get('authorization');

    const result = await createTrip({ authHeader, organizationId, formData });

    if (result.authError) {
      return NextResponse.json({ error: result.authError }, { status: result.authStatus ?? 401 });
    }

    if (result.limitError) {
      const translateList = await getRequestTranslator('trips.list');
      const message = tripLimitMessage(result.limitError.maxActieveReizen, translateList);
      return NextResponse.json({ error: message, ...result.limitError, message }, { status: 403 });
    }

    if (result.validationError) {
      const translateRefusals = await getRequestTranslator('trips.refusals');
      return NextResponse.json(
        { error: localizeRefusalText(result.validationError, translateRefusals) },
        { status: result.validationStatus ?? 400 },
      );
    }

    return NextResponse.json({ trip: result.trip }, { status: 201 });
  } catch (error) {
    void sendAlert({
      severity: 'P3',
      eventKey: 'api.trips.create.unhandled',
      title: 'Unhandled error creating a trip',
      organizationId,
    });
    const translateRefusals = await getRequestTranslator('trips.refusals');
    return apiError(translateRefusals('createFailed'), 500, { error: error, context: 'trips' });
  }
}

export const POST = withFailedRequestLog('/api/trips', handlePost);
