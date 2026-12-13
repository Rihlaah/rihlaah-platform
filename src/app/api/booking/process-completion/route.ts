import { NextResponse } from 'next/server';

import { processCompletion } from '@/lib/services/booking/booking-completion-service';
import { mapBookingErrorToResponse } from '@/lib/services/booking/booking-error-mapper';

import type { NextRequest } from 'next/server';

export async function POST(request: NextRequest) {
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
    return mapBookingErrorToResponse(error, 'process-completion');
  }
}
