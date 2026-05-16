import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { getUnassignedReasonsForAccommodation } from '@/lib/services/room-assignment/unassigned-pilgrim-reasons-fetch-service';

import type { NextRequest } from 'next/server';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ accommodationId: string }> },
) {
  try {
    const { accommodationId } = await params;

    const reasons = await getUnassignedReasonsForAccommodation(accommodationId);

    return NextResponse.json(reasons);
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, { error, context: 'unassigned-reasons' });
  }
}
