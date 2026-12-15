import { NextResponse } from 'next/server';

import { processCompletion } from '@/lib/services/booking/booking-completion-service';
import { getRequestBookingErrors } from '@/lib/services/booking/request-booking-errors';

import type { NextRequest } from 'next/server';

// Card #703: the refusals are in the language of the request (the profile page sends it).
export async function POST(request: NextRequest) {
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
