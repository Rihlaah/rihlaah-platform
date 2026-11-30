import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { validateBody } from '@/lib/helpers/api-validation';
import { sendAlert } from '@/lib/monitoring/alert';
import { createTrip } from '@/lib/services/trip/trip-create-service';
import { TRIP_CREATE_FAILED_MESSAGE } from '@/lib/services/trip/trip-refusals';
import { createTripSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

export async function POST(req: NextRequest) {
  let organizationId: string | undefined;
  try {
    const body = await req.json();
    const validation = validateBody(createTripSchema, body);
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
      return NextResponse.json(
        { error: result.limitError.message, ...result.limitError },
        { status: 403 },
      );
    }

    if (result.validationError) {
      return NextResponse.json(
        { error: result.validationError },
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
    return apiError(TRIP_CREATE_FAILED_MESSAGE, 500, { error: error, context: 'trips' });
  }
}
