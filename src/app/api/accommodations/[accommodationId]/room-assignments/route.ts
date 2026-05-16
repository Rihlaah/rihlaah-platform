import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { getRoomAssignmentsForAccommodation } from '@/lib/services/room-assignment/room-assignments-fetch-service';

import type { NextRequest } from 'next/server';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ accommodationId: string }> },
) {
  try {
    const { accommodationId } = await params;

    const assignments = await getRoomAssignmentsForAccommodation(accommodationId);

    return NextResponse.json(assignments);
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, { error, context: 'room-assignments' });
  }
}
