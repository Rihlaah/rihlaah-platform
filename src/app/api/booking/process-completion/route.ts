import { NextResponse } from 'next/server';

import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { processCompletion } from '@/lib/services/booking/booking-completion-service';
import { getRequestBookingErrors } from '@/lib/services/booking/request-booking-errors';

import type { NextRequest } from 'next/server';

// Card #703: the refusals are in the language of the request (the profile page sends it).
async function handlePost(request: NextRequest) {
  const { mapError } = await getRequestBookingErrors();
  try {
    const body = await request.json();

    const result = await processCompletion({
      token: body.token,
      pilgrims: body.pilgrims,
      expectedVersion:
        typeof body.expected_version === 'number' ? body.expected_version : undefined,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return mapError(error, 'process-completion');
  }
}

export const POST = withFailedRequestLog('/api/booking/process-completion', handlePost);
